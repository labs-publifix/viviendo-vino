import "server-only";
import { Resend } from "resend";
import { CONTACTO, renderCobroRechazadoEquipo, renderNuevoPedidoEquipo, renderPagoRechazado, renderPedidoConfirmado, renderPedidoEntregado, renderPedidoEnviado, type PedidoCorreo } from "@/lib/email/pedido";
import { registrarCorreo, type TipoCorreo } from "@/lib/email/registro";
import { registrarCompraLista } from "@/lib/lista/regalo";
import { unirFolios } from "./pedidos";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Envía los correos de un pedido. Se llama con after(): el panel responde de inmediato y el correo sale después.
// Cada envío (o su falla) queda en correos_enviados; en el log del servidor nunca va el correo de nadie.
// Si algo falla no deshace el cambio del pedido: se puede reenviar desde su historial.

export type CorreoPedido = "pagado" | "enviado" | "entregado" | "rechazado";

async function leer(id: string): Promise<(PedidoCorreo & { aliadoId: string; email: string; telefono: string; pagadoAt: string | null }) | null> {
  const db = supabaseAdmin();
  // "*": las columnas de envío por botella (venta, botellas, envio_gratis…) existen desde la F1; si faltan, es kits.
  const { data: p } = await db.from("pedidos").select("*").eq("id", id).maybeSingle();
  if (!p) return null;
  const [kitsR, plazoR, guiasR, compraR] = await Promise.all([
    db.from("pedido_kits").select("id, grupo, posicion").eq("pedido_id", id).order("posicion"),
    db.from("configuracion_comercial").select("*").eq("aliado_id", p.aliado_id).maybeSingle(),
    db.from("pedido_guias").select("guia, created_at").eq("pedido_id", id).order("created_at"),
    p.compra_id ? db.from("pedidos").select("id").eq("compra_id", p.compra_id).order("created_at").order("folio") : Promise.resolve({ data: [{ id }] }),
  ]);
  const hermanos = (compraR.data ?? []) as { id: string }[];
  const guias = ((guiasR.data ?? []) as { guia: string }[]).map((g) => g.guia);
  const kits = kitsR.data ?? [];
  const items = kits.length ? ((await db.from("pedido_items").select("kit_id, nombre, cantidad").in("kit_id", kits.map((k) => k.id))).data ?? []) : [];
  return {
    id: p.id,
    folio: p.folio,
    prueba: p.prueba,
    aliadoId: p.aliado_id,
    email: p.cliente_email,
    telefono: (p.cliente_telefono as string | null) ?? "",
    factura: Boolean(p.factura),
    cliente: p.cliente_nombre,
    total: p.total_centavos,
    descuento: Number(p.descuento_centavos ?? 0),
    codigo: (p.codigo as string | null) ?? null,
    kits: kits.map((k) => ({ grupo: k.grupo, items: items.filter((i) => i.kit_id === k.id).map((i) => ({ cantidad: i.cantidad, nombre: i.nombre })) })),
    envio: { calle: p.calle, colonia: p.colonia, codigoPostal: p.codigo_postal, ciudad: p.ciudad, estado: p.estado_mx, recibe: p.recibe ?? "" },
    paqueteria: p.paqueteria ?? "",
    guia: p.guia ?? "",
    guias: guias.length ? guias : p.guia ? [p.guia as string] : [],
    plazo: (plazoR.data?.plazo_entrega_texto as string | null) ?? "",
    plazoDias: (plazoR.data?.plazo_preparacion_dias as number | null) ?? null,
    pagadoAt: (p.pagado_at as string | null) ?? null,
    venta: p.venta === "botellas" ? "botellas" : "kits",
    botellas: Number(p.botellas ?? 0) || items.reduce((t, i) => t + Number(i.cantidad), 0),
    subtotal: Number(p.subtotal_centavos ?? 0),
    envioCobro: Number(p.envio_centavos ?? 0),
    envioGratis: Boolean(p.envio_gratis),
    envioAliado: Number(p.envio_aliado_centavos ?? 0),
    envioN: hermanos.length > 1 ? { n: Math.max(1, hermanos.findIndex((h) => h.id === id) + 1), de: hermanos.length } : undefined,
  };
}

/**
 * Avisos internos de pagos (9 dic 2026): admin y atención activos, más hola@viviendovino.com. La gente de los
 * aliados no los recibe.
 */
async function equipoInterno(): Promise<string[]> {
  const { data } = await supabaseAdmin().from("admin_usuarios").select("email, rol").eq("activo", true);
  const internos = (data ?? []).filter((u) => u.rol === "admin" || u.rol === "atencion").map((u) => String(u.email).toLowerCase());
  return [...new Set([...internos, CONTACTO.toLowerCase()])];
}

/**
 * Un cobro con tarjeta de esta compra no se aprobó (al cobrar, después del reto del banco o tras la revisión
 * antifraude): aviso al equipo interno con el motivo y los datos del cliente para darle seguimiento.
 */
export async function avisarCobroRechazado(compraId: string, r: { motivo: string; codigo: string; estado: string }, origen: string): Promise<void> {
  const pedidos = await leerCompra(compraId);
  if (!pedidos.length) return;
  const resumen = resumenCompra(pedidos);
  const correo = renderCobroRechazadoEquipo(resumen, r, `${origen}/admin/pedidos/${pedidos[0].id}`);
  for (const to of await equipoInterno()) await mandar(pedidos[0], "cobro_rechazado_equipo", "equipo", to, correo);
}

/**
 * Correos del equipo que deben enterarse de un pedido nuevo: admin, atención, la gente activa de ese aliado y
 * hola@viviendovino.com (16 dic 2026).
 */
async function equipo(aliadoId: string): Promise<string[]> {
  const { data } = await supabaseAdmin().from("admin_usuarios").select("email, rol, aliado_id").eq("activo", true);
  const personas = (data ?? []).filter((u) => u.rol === "admin" || u.rol === "atencion" || (u.rol === "aliado" && u.aliado_id === aliadoId)).map((u) => String(u.email).toLowerCase());
  return [...new Set([...personas, CONTACTO.toLowerCase()])];
}

const RENDER = { pagado: renderPedidoConfirmado, enviado: renderPedidoEnviado, entregado: renderPedidoEntregado, rechazado: renderPagoRechazado } as const;
const TIPO: Record<CorreoPedido, TipoCorreo> = { pagado: "pedido_confirmado", enviado: "pedido_enviado", entregado: "pedido_entregado", rechazado: "pedido_pago_rechazado" };

type Correo = { subject: string; html: string; text: string };

async function mandar(p: { id: string; folio: string }, tipo: TipoCorreo, para: "cliente" | "equipo", to: string, correo: Correo, extra: { reenvio?: boolean; usuarioId?: string | null } = {}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  let resultado: { id?: string | null; error?: string | null };
  if (!apiKey || !from) {
    console.error("pedidos: faltan RESEND_API_KEY o EMAIL_FROM; no se mandó el correo", tipo);
    resultado = { error: "sin_configuracion" };
  } else {
    try {
      // Cada correo al cliente (compra, envío, entrega, pago no aprobado, reenvíos) llega también, en copia oculta,
      // a hola@viviendovino.com (16 dic 2026). El cliente no ve esa copia.
      const copia = para === "cliente" && to.toLowerCase() !== CONTACTO.toLowerCase() ? { bcc: CONTACTO } : {};
      const { data, error } = await new Resend(apiKey).emails.send({ from, to, replyTo: CONTACTO, ...copia, ...correo });
      resultado = error ? { error: error.name } : { id: data?.id ?? null };
    } catch (e) {
      resultado = { error: e instanceof Error ? e.name : "error" };
    }
    if (resultado.error) console.error(`pedidos: no se mandó el correo (${tipo}, ${para}) de ${p.folio}`, resultado.error);
  }
  await registrarCorreo({ tipo, para, destinatario: to, asunto: correo.subject, pedidoId: p.id, resultado, ...extra });
  return !resultado.error;
}

/**
 * Correos de un solo pedido según el paso: pagado (cliente + equipo; desde el panel), enviado y entregado (cliente).
 * El pago de la tienda usa enviarCorreosCompra (un resumen por compra).
 * `origen` es el sitio del panel para el enlace del aviso al equipo (www o dev). `cliente: false` no le escribe al
 * cliente (pagos de prueba del checkout de dev hechos con un correo que no es del equipo).
 */
export async function enviarCorreosPedido(id: string, paso: CorreoPedido, origen: string, opciones: { cliente?: boolean } = {}): Promise<void> {
  const p = await leer(id);
  if (!p) return;
  // Al pagarse: marca la compra en la lista de espera y revisa si lleva el descorchador de regalo.
  if (paso === "pagado") p.descorchador = await registrarCompraLista({ email: p.email, pagadoAt: p.pagadoAt, prueba: p.prueba });
  if (opciones.cliente !== false) await mandar(p, TIPO[paso], "cliente", p.email, RENDER[paso](p));
  if (paso === "pagado") {
    const aviso = renderNuevoPedidoEquipo(p, `${origen}/admin/pedidos/${p.id}`);
    for (const to of await equipo(p.aliadoId)) await mandar(p, "pedido_equipo", "equipo", to, aviso);
  }
}

type Leido = NonNullable<Awaited<ReturnType<typeof leer>>>;

/** Los pedidos de una compra (uno por aliado), ya leídos para los correos. */
async function leerCompra(compraId: string): Promise<Leido[]> {
  const { data } = await supabaseAdmin().from("pedidos").select("id").eq("compra_id", compraId).order("created_at").order("folio");
  const out: Leido[] = [];
  for (const x of data ?? []) {
    const p = await leer(x.id as string);
    if (p) out.push(p);
  }
  return out;
}

/**
 * Resumen de la compra para el cliente: todos sus pedidos en un correo, con la selección y el folio de cada uno.
 * Se registra en el primer pedido de la compra.
 */
function resumenCompra(pedidos: Leido[]): Leido {
  const [p] = pedidos;
  if (pedidos.length === 1) return p;
  return {
    ...p,
    folio: unirFolios(pedidos.map((x) => x.folio)),
    total: pedidos.reduce((t, x) => t + x.total, 0),
    descuento: pedidos.reduce((t, x) => t + x.descuento, 0),
    subtotal: pedidos.reduce((t, x) => t + (x.subtotal ?? 0), 0),
    botellas: pedidos.reduce((t, x) => t + (x.botellas ?? 0), 0),
    kits: pedidos.flatMap((x) => x.kits),
    // Cada aliado tiene su propio plazo: en el resumen va el de cada envío, no uno solo.
    plazo: "",
    selecciones: pedidos.map((x) => ({
      nombre: x.kits[0]?.grupo ?? "",
      folio: x.folio,
      botellas: x.botellas,
      envioCobro: x.envioCobro,
      envioGratis: x.envioGratis,
      plazo: x.plazo,
      items: x.kits.flatMap((k) => k.items),
    })),
  };
}

/**
 * Correos de una compra que se pagó (o cuyo pago no se aprobó). Al cliente, un solo resumen con todas sus
 * selecciones. Al equipo, un aviso por pedido: la gente de cada aliado recibe solo el suyo.
 */
export async function enviarCorreosCompra(compraId: string, paso: Extract<CorreoPedido, "pagado" | "rechazado">, origen: string, opciones: { cliente?: boolean } = {}): Promise<void> {
  const pedidos = await leerCompra(compraId);
  if (!pedidos.length) return;
  // El descorchador de regalo va una sola vez por compra: en la caja del primer pedido.
  if (paso === "pagado") pedidos[0].descorchador = await registrarCompraLista({ email: pedidos[0].email, pagadoAt: pedidos[0].pagadoAt, prueba: pedidos[0].prueba });
  const resumen = resumenCompra(pedidos);
  if (opciones.cliente !== false) await mandar(pedidos[0], TIPO[paso], "cliente", resumen.email, RENDER[paso](resumen));
  if (paso === "pagado") {
    for (const p of pedidos) {
      const aviso = renderNuevoPedidoEquipo(p, `${origen}/admin/pedidos/${p.id}`);
      for (const to of await equipo(p.aliadoId)) await mandar(p, "pedido_equipo", "equipo", to, aviso);
    }
  }
}

/**
 * Reenvía al cliente uno de sus correos (desde el historial del pedido). La confirmación de pago es el resumen de
 * toda su compra; en camino y entregado son de cada pedido. true si Resend lo aceptó.
 */
export async function reenviarCorreoCliente(id: string, paso: CorreoPedido, usuarioId: string): Promise<boolean> {
  const p = await leer(id);
  if (!p) return false;
  if (paso === "pagado" || paso === "rechazado") {
    const { data } = await supabaseAdmin().from("pedidos").select("compra_id").eq("id", id).maybeSingle();
    const pedidos = data?.compra_id ? await leerCompra(data.compra_id as string) : [p];
    if (paso === "pagado") pedidos[0].descorchador = await registrarCompraLista({ email: p.email, pagadoAt: p.pagadoAt, prueba: p.prueba });
    return mandar(p, TIPO[paso], "cliente", p.email, RENDER[paso](resumenCompra(pedidos.length ? pedidos : [p])), { reenvio: true, usuarioId });
  }
  return mandar(p, TIPO[paso], "cliente", p.email, RENDER[paso](p), { reenvio: true, usuarioId });
}
