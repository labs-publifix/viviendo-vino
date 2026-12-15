import "server-only";
import { randomUUID } from "node:crypto";
import { checkoutSchema, type CheckoutInput } from "@/lib/checkout/schema";
import { type CartInput } from "@/lib/cart/validate";
import { descuentoCompra, normalizarCodigo, textoMotivo, type MotivoCodigo, type TipoCodigo } from "@/lib/descuentos/rules";
import { leerFaltantes, type Faltante } from "@/lib/inventario/rules";
import { validateKit, type KitWine } from "@/lib/kit/rules";
import { validarLineas, type Linea } from "@/lib/cart/lineas";
import { envioSeleccion } from "@/lib/envio/rules";
import { getDatosEnvio } from "@/lib/envio/repo";
import type { TipoCorreo } from "@/lib/email/tipos";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { SELECCION_SIN_ALIAS } from "@/lib/catalog/selection";
import { comisionMPEstimada, esVenta, puedeVerPedido, repartirCompra, resumenFinanzas, veCorreoCliente, veMargen, veParteAliado, veTotalCobrado, type EstadoPedido } from "./pedidos-rules";
import type { AdminUser } from "./session";
import { pedidosConDescorchador } from "@/lib/lista/regalo";

// Pedidos y Finanzas. Crear un pedido: el servidor vuelve a validar al cliente y cada kit y toma precios,
// nombres y comisión de la base en ese momento (sin caché); lo que mande el navegador solo aporta slugs y
// cantidades. Leer: el aliado solo recibe lo suyo, y el dinero y el correo del cliente solo a quien le toca.

const MAX_LISTA = 2000;

function fallo(error: { code?: string } | null, what: string) {
  if (!error) return;
  console.error(`admin/pedidos: no se pudo leer ${what}`, error.code);
  throw new Error(`No se pudo leer ${what}.`);
}
function check<T>(r: { data: T[] | null; error: { code?: string } | null }, what: string): T[] {
  fallo(r.error, what);
  return r.data ?? [];
}


// ---------- Crear ----------

export type CrearPedido = {
  customer: CheckoutInput;
  kits: CartInput["kits"];
  /** Venta por botella: el carrito como botellas sueltas. Si viene, se usa en lugar de `kits` y se cobra envío. */
  lineas?: Linea[] | null;
  estado: Extract<EstadoPedido, "pendiente_pago" | "pagado">;
  prueba: boolean;
  origen?: string | null;
  por?: Pick<AdminUser, "id" | "nombre"> | null;
  /** Pedido de la tienda: aparta las botellas estos minutos; tokenHash es la llave del navegador que lo pidió. */
  reserva?: { minutos: number; tokenHash: string } | null;
  /** Código de descuento que escribió el cliente (la base revisa vigencia y usos al crear el pedido). */
  codigo?: string | null;
};
/** cambios: existencias antes y después de cada vino (solo si el pedido nació pagado), para los avisos de umbral. */
export type CambioInventario = { productoId: string; antes: number; despues: number };
export type CrearResultado =
  /** id: la compra (un solo cobro y apartado); pedidos: uno por aliado; folio: sus folios unidos para el cliente. */
  | { ok: true; id: string; pedidos: { id: string; folio: string }[]; folio: string; expiraAt: string | null; cambios: CambioInventario[]; descuento: number; total: number; codigo: string | null }
  | { ok: false; error: string; faltantes?: Faltante[]; codigo?: MotivoCodigo };

/** [{producto_id, antes, despues}] de la base → CambioInventario[]. */
export function leerCambios(x: unknown): CambioInventario[] {
  return Array.isArray(x) ? x.map((c) => ({ productoId: String(c.producto_id), antes: Number(c.antes), despues: Number(c.despues) })) : [];
}

/** Columnas del cliente y su envío a partir de los datos ya validados del checkout. */
export function datosCliente(c: CheckoutInput) {
  return {
    cliente_nombre: c.name,
    cliente_email: c.email,
    cliente_telefono: c.phone,
    calle: c.street,
    colonia: c.neighborhood,
    codigo_postal: c.postalCode,
    ciudad: c.city,
    estado_mx: c.state,
    referencias: c.references,
    recibe: c.receiver,
    factura: c.invoice,
    promos: c.promos,
  };
}

export async function crearPedido(input: CrearPedido): Promise<CrearResultado> {
  const cliente = checkoutSchema.safeParse(input.customer);
  if (!cliente.success) return { ok: false, error: "Los datos del cliente no son válidos." };
  const porBotella = !!input.lineas?.length;
  if (!porBotella && input.kits.length === 0) return { ok: false, error: "El pedido no tiene kits." };
  const c = cliente.data;
  const db = supabaseAdmin();

  // Precios del momento, directo de la base.
  const slugs = [...new Set(porBotella ? input.lineas!.map((l) => l.slug) : input.kits.flatMap((k) => k.items.map((i) => i.slug)))];
  const productos = check(
    await db.from("productos").select("id, slug, nombre_oficial, precio_centavos, precio_aliado_centavos, disponible, activo, aliado_id").in("slug", slugs),
    "los vinos",
  );
  const porSlug = new Map(productos.map((p) => [p.slug as string, p]));
  const wines = new Map<string, KitWine>(
    // Las existencias las revisa la base al crear el pedido (con los vinos bloqueados); aquí solo lo activo.
    productos.map((p) => [p.slug, { slug: p.slug, name: p.nombre_oficial, selection: p.aliado_id, priceCents: p.precio_centavos, available: p.activo }]),
  );

  // La compra se parte en un pedido por aliado: cada uno prepara y envía lo suyo. El cobro es uno solo.
  // Kits: cada kit es de un solo aliado (la regla del kit). Botellas: se agrupan por aliado y cada grupo es un
  // paquete (un renglón de pedido_kits) con su envío.
  type Grupo = { selection: string; lines: { slug: string; name: string; quantity: number; priceCents: number }[]; totalCents: number };
  const grupos: Grupo[] = [];
  const envios = porBotella ? await getDatosEnvio([...new Set(productos.map((p) => p.aliado_id as string))]) : null;
  if (porBotella) {
    const v = validarLineas(input.lineas!, wines, envios!.config.maxBotellas);
    if (!v.ok) return { ok: false, error: v.message };
    for (const g of v.grupos) grupos.push({ selection: g.selection, lines: g.lines, totalCents: g.subtotalCents });
  } else {
    for (const k of input.kits) {
      const v = validateKit(k.items, wines);
      if (!v.ok) return { ok: false, error: v.message };
      grupos.push(v);
    }
  }
  const aliadoIds = [...new Set(grupos.map((v) => v.selection))];
  const aliadosRes = await db.from("aliados").select("id, activo, nombre_publico").in("id", aliadoIds);
  const aliadosRows = aliadosRes.error?.code === "42703" ? check(await db.from("aliados").select("id, activo").in("id", aliadoIds), "los aliados") : check(aliadosRes, "los aliados");
  const aliadoDe = new Map(aliadosRows.map((a) => [a.id as string, a as { id: string; activo: boolean; nombre_publico?: string | null }]));
  if (aliadoIds.some((id) => !aliadoDe.get(id)?.activo)) return { ok: false, error: "Ese aliado está en pausa." };

  const partes = aliadoIds.map((aliadoId) => {
    // Cada paquete guarda el alias de su selección (lo que vio el cliente), nunca el nombre real del aliado.
    const seleccion = (aliadoDe.get(aliadoId)?.nombre_publico ?? "").trim() || SELECCION_SIN_ALIAS;
    const kits = grupos
      .filter((v) => v.selection === aliadoId)
      .map((v) => ({
        grupo: seleccion,
        total_centavos: v.totalCents,
        items: v.lines.map((l) => ({
          producto_id: porSlug.get(l.slug)!.id,
          slug: l.slug,
          nombre: l.name,
          precio_centavos: l.priceCents,
          precio_aliado_centavos: porSlug.get(l.slug)!.precio_aliado_centavos as number | null,
          cantidad: l.quantity,
        })),
      }));
    return { aliadoId, kits };
  });

  // Modelo broker: sin precio acordado no se puede saber cuánto le toca al aliado, así que no se vende.
  const lineas = partes.flatMap((p) => p.kits.flatMap((k) => k.items));
  if (lineas.some((l) => l.precio_aliado_centavos === null)) return { ok: false, error: "Un vino del pedido no tiene precio acordado con el aliado." };
  const sumas: { subtotal: number; aliado: number; botellas: number; envioCliente: number; envioAliado: number; apoyo: number; gratis: boolean }[] = [];
  for (const p of partes) {
    const ls = p.kits.flatMap((k) => k.items);
    const subtotal = ls.reduce((s, l) => s + l.precio_centavos * l.cantidad, 0);
    const botellas = ls.reduce((s, l) => s + l.cantidad, 0);
    let envio = { gratis: false, clienteCentavos: 0, aliadoCentavos: 0, apoyoCentavos: 0 };
    if (porBotella) {
      const e = envioSeleccion({ subtotalCentavos: subtotal, botellas }, envios!.config, envios!.tablaDe(p.aliadoId));
      if (!e.ok) return { ok: false, error: "No pudimos calcular el envío de tu compra. Escríbenos a hola@viviendovino.com." };
      envio = e;
    }
    sumas.push({
      subtotal,
      aliado: ls.reduce((s, l) => s + l.precio_aliado_centavos! * l.cantidad, 0),
      botellas,
      envioCliente: envio.clienteCentavos,
      envioAliado: envio.aliadoCentavos,
      apoyo: envio.apoyoCentavos,
      gratis: envio.gratis,
    });
  }

  // Código de descuento: uno por compra. Sale del margen de Viviendo Vino y nunca baja de "acordado + comisión de MP".
  let codigo: { id: string; codigo: string } | null = null;
  let descuento = 0;
  let porParte: number[] | undefined;
  if (input.codigo) {
    const texto = normalizarCodigo(input.codigo);
    const cols = "id, codigo, tipo, valor, tope_centavos, min_kits, min_botellas, min_subtotal_centavos";
    let res = await db.from("codigos_descuento").select(cols).eq("codigo", texto).maybeSingle();
    // Base sin el SQL de venta por botella: sin mínimos en botellas ni en pesos.
    if (res.error?.code === "42703") res = (await db.from("codigos_descuento").select("id, codigo, tipo, valor, tope_centavos, min_kits").eq("codigo", texto).maybeSingle()) as typeof res;
    fallo(res.error, "el código de descuento");
    const cd = res.data as { id: string; codigo: string; tipo: TipoCodigo; valor: number; tope_centavos: number | null; min_kits: number | null; min_botellas?: number | null; min_subtotal_centavos?: number | null } | null;
    if (!cd) return { ok: false, error: textoMotivo("no_existe"), codigo: "no_existe" };
    const regla = { tipo: cd.tipo, valor: cd.valor, topeCentavos: cd.tope_centavos, minKits: cd.min_kits, minBotellas: cd.min_botellas ?? null, minSubtotalCentavos: cd.min_subtotal_centavos ?? null };
    const d = descuentoCompra(regla, sumas, porBotella ? null : input.kits.length);
    if (!d.ok) return { ok: false, error: textoMotivo(d.motivo, regla), codigo: d.motivo };
    descuento = d.descuento;
    porParte = d.porParte;
    codigo = { id: cd.id, codigo: cd.codigo };
  }
  const reparto = repartirCompra(sumas, descuento, porParte);
  const compraId = randomUUID();

  const pedidos = partes.map((parte, n) => {
    const r = reparto[n];
    return {
      pedido: {
        compra_id: compraId,
        compra_kits: porBotella ? 0 : input.kits.length,
        aliado_id: parte.aliadoId,
        estado: input.estado,
        prueba: input.prueba,
        ...datosCliente(c),
        origen: input.origen ?? null,
        subtotal_centavos: r.subtotal,
        envio_centavos: r.envio,
        total_centavos: r.total,
        modelo: "broker",
        comision_bps: null,
        // En el modelo broker comision_centavos guarda el margen bruto de Viviendo Vino.
        comision_centavos: r.margen,
        aliado_centavos: r.aliado,
        comision_mp_centavos: r.mp,
        codigo_id: codigo?.id ?? null,
        codigo: codigo?.codigo ?? null,
        descuento_centavos: r.descuento,
        reserva_minutos: input.reserva?.minutos ?? null,
        reserva_token_hash: input.reserva?.tokenHash ?? null,
        // Venta por botella: el envío de este pedido (crear_compra lo guarda). Los kits no llevan envío.
        ...(porBotella
          ? { venta: "botellas", envio_gratis: sumas[n].gratis, envio_aliado_centavos: r.envioAliado, apoyo_envio_centavos: sumas[n].apoyo }
          : {}),
      },
      kits: parte.kits,
    };
  });
  const evento = {
    detalle: `${input.prueba ? "Pedido de prueba creado desde el panel" : "Pedido creado en la tienda"}${pedidos.length > 1 ? ` (compra de ${pedidos.length} selecciones)` : ""}`,
    usuario_id: input.por?.id ?? "",
    usuario_nombre: input.por?.nombre ?? null,
  };
  const { data, error } = await db.rpc("crear_compra", { p_pedidos: pedidos, p_evento: evento });
  const rows = (Array.isArray(data) ? data : []) as { pedido_id: string; pedido_folio: string; cambios: unknown; reserva_expira_at: string | null }[];
  if (error?.message === "codigo_invalido") {
    const motivo = String(error.details ?? "no_existe") as MotivoCodigo;
    return { ok: false, error: textoMotivo(motivo), codigo: motivo };
  }
  if (error?.message === "sin_existencias") {
    const faltantes = leerFaltantes(error.details);
    return { ok: false, error: "Ya no hay suficientes botellas de un vino de tu carrito.", faltantes };
  }
  if (error || rows.length !== pedidos.length) {
    console.error("admin/pedidos: no se pudo crear el pedido", error?.code);
    return { ok: false, error: "No se pudo crear el pedido. Intenta otra vez." };
  }
  const total = reparto.reduce((s, r) => s + r.total, 0);
  const expiras = rows.map((r) => r.reserva_expira_at).filter((x): x is string => !!x);
  return {
    ok: true,
    id: compraId,
    pedidos: rows.map((r) => ({ id: r.pedido_id, folio: r.pedido_folio })),
    folio: unirFolios(rows.map((r) => r.pedido_folio)),
    expiraAt: expiras.length ? expiras.sort()[0] : null,
    cambios: rows.flatMap((r) => leerCambios(r.cambios)),
    descuento,
    total,
    codigo: codigo?.codigo ?? null,
  };
}

/** "VV-1004" · "VV-1004 y VV-1005" · "VV-1004, VV-1005 y VV-1006". */
export function unirFolios(folios: string[]): string {
  if (folios.length <= 1) return folios[0] ?? "";
  return `${folios.slice(0, -1).join(", ")} y ${folios[folios.length - 1]}`;
}

// ---------- Leer ----------

export type PedidoFila = {
  id: string;
  folio: string;
  creado: string;
  estado: EstadoPedido;
  prueba: boolean;
  aliadoId: string;
  /** Nombre real del aliado y, al lado, el alias con el que se vende en la tienda. */
  aliado: string;
  /** Pedidos de su compra (1 = compra de un solo aliado). */
  compraPedidos: number;
  cliente: string;
  email: string;
  ciudad: string;
  kits: number;
  /** Botellas del pedido (venta por botella: las suyas; pedidos de kits: 6 por kit). */
  botellas: number;
  /** Pedidos de su compra que ya salieron (enviados o entregados). */
  compraEnviados: number;
  /** Pagado y sin enviar después de los días de preparación del aliado. */
  atrasado: boolean;
  /** Lo cobrado al cliente: admin y atención (el aliado no ve el precio público). */
  total: number | null;
  /** Margen bruto de Viviendo Vino: solo admin. */
  margen: number | null;
  /** Lo del aliado (precios acordados): admin y el aliado. */
  paraAliado: number | null;
  /** Pago pendiente que Mercado Pago está revisando (o esperando el reto 3-D Secure del banco): no se prepara aún. */
  pagoEnRevision: boolean;
  /** Lleva el descorchador de regalo de la lista de espera (lib/lista/regalo-rules.ts). */
  descorchador: boolean;
};

/**
 * El descorchador de regalo va una vez por compra: en su primer pedido. De los pedidos que califican, deja solo los
 * que son el primero de su compra (los de antes son compras de un pedido).
 */
async function primeroDeCompra(conRegalo: Set<string>, pedidos: { id: string; compra_id?: string | null }[]): Promise<Set<string>> {
  const compras = [...new Set(pedidos.filter((p) => conRegalo.has(p.id) && p.compra_id).map((p) => p.compra_id as string))];
  if (!compras.length) return conRegalo;
  const { data, error } = await supabaseAdmin().from("pedidos").select("id, compra_id, created_at, folio").in("compra_id", compras).order("created_at").order("folio");
  if (error) return conRegalo;
  const primero = new Map<string, string>();
  for (const x of data ?? []) if (!primero.has(x.compra_id as string)) primero.set(x.compra_id as string, x.id as string);
  return new Set([...conRegalo].filter((id) => {
    const compra = pedidos.find((p) => p.id === id)?.compra_id;
    return !compra || primero.get(compra) === id;
  }));
}

/** "In Vino Veritas · La Selezione": nombre real (solo el panel lo ve) y alias de la tienda. */
function etiquetaAliado(a: { nombre?: unknown; nombre_publico?: unknown }): string {
  const alias = String(a.nombre_publico ?? "").trim();
  return `${String(a.nombre ?? "")}${alias ? ` · ${alias}` : ""}`;
}

export async function getPedidos(user: AdminUser): Promise<PedidoFila[]> {
  if (user.rol === "aliado" && !user.aliadoId) return [];
  const db = supabaseAdmin();
  let q = db
    .from("pedidos")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(MAX_LISTA);
  if (user.rol === "aliado") q = q.eq("aliado_id", user.aliadoId!);
  const [rows, aliados, plazos] = await Promise.all([q, db.from("aliados").select("id, nombre, nombre_publico"), db.from("configuracion_comercial").select("aliado_id, plazo_preparacion_dias")]);
  const plazo = new Map((plazos.data ?? []).map((x) => [x.aliado_id as string, x.plazo_preparacion_dias as number | null]));
  const nombres = new Map(check(aliados, "los aliados").map((a) => [a.id as string, etiquetaAliado(a)]));
  const correo = veCorreoCliente(user.rol);
  const lista = check(rows, "los pedidos");
  const porCompra = new Map<string, number>();
  const enviadosCompra = new Map<string, number>();
  for (const p of lista) {
    porCompra.set(p.compra_id, (porCompra.get(p.compra_id) ?? 0) + 1);
    if (p.estado === "enviado" || p.estado === "entregado") enviadosCompra.set(p.compra_id, (enviadosCompra.get(p.compra_id) ?? 0) + 1);
  }
  const ahora = Date.now();
  // Atrasado: pagado o en preparación y ya pasaron sus días de preparación (días naturales; sin plazo, 3).
  const atrasado = (p: (typeof lista)[number]) =>
    (p.estado === "pagado" || p.estado === "preparando") && Boolean(p.pagado_at) && ahora - Date.parse(p.pagado_at) > ((plazo.get(p.aliado_id) ?? 3) + 1) * 86_400_000;
  const conRegalo = await primeroDeCompra(await pedidosConDescorchador(lista.map((p) => ({ id: p.id, email: p.cliente_email, pagadoAt: p.pagado_at }))).catch(() => new Set<string>()), lista);
  return lista.map((p) => ({
    id: p.id,
    folio: p.folio,
    creado: p.created_at,
    estado: p.estado,
    prueba: p.prueba,
    aliadoId: p.aliado_id,
    aliado: nombres.get(p.aliado_id) ?? "",
    compraPedidos: porCompra.get(p.compra_id) ?? 1,
    cliente: p.cliente_nombre,
    email: correo ? p.cliente_email : "",
    ciudad: [p.ciudad, p.estado_mx].filter(Boolean).join(", "),
    kits: p.kits,
    botellas: p.venta === "botellas" && p.botellas ? Number(p.botellas) : Number(p.kits ?? 0) * 6,
    compraEnviados: enviadosCompra.get(p.compra_id) ?? 0,
    atrasado: atrasado(p),
    total: veTotalCobrado(user.rol) ? p.total_centavos : null,
    margen: veMargen(user.rol) ? p.comision_centavos : null,
    paraAliado: veParteAliado(user.rol) ? p.aliado_centavos : null,
    pagoEnRevision: p.estado === "pendiente_pago" && /^(processing|in_review|action_required)\//.test(String(p.mp_estado ?? "")),
    descorchador: conRegalo.has(p.id),
  }));
}

export type PedidoDetalle = Awaited<ReturnType<typeof getPedido>>;

/** Un pedido con sus kits, historial y pagos. null si no existe o no le toca a esta persona. */
export async function getPedido(user: AdminUser, id: string) {
  const db = supabaseAdmin();
  const { data: p, error } = await db.from("pedidos").select("*").eq("id", id).maybeSingle();
  fallo(error, "el pedido");
  if (!p || !puedeVerPedido(user, { aliadoId: p.aliado_id })) return null;
  const [kitsR, eventosR, pagosR, aliadoR, correosR, guiasR] = await Promise.all([
    db.from("pedido_kits").select("id, posicion, grupo, total_centavos").eq("pedido_id", id).order("posicion"),
    db.from("pedido_eventos").select("id, created_at, tipo, estado, detalle, usuario_nombre").eq("pedido_id", id).order("created_at"),
    db.from("pagos").select("id, created_at, proveedor, referencia, estado, monto_centavos, comision_proveedor_centavos").eq("pedido_id", id).order("created_at"),
    db.from("aliados").select("nombre, nombre_publico").eq("id", p.aliado_id).maybeSingle(),
    db.from("correos_enviados").select("id, created_at, tipo, para, destinatario, estado, reenvio").eq("pedido_id", id).order("created_at"),
    db.from("pedido_guias").select("id, created_at, paqueteria, guia").eq("pedido_id", id).order("created_at"),
  ]);
  // Sin el SQL de venta por botella no hay tabla de guías: se usa la guía del pedido.
  const guias = guiasR.error ? [] : (guiasR.data ?? []).map((g) => ({ id: String(g.id), paqueteria: g.paqueteria as string, guia: g.guia as string }));
  // Los demás pedidos de su compra (otros aliados, mismo cobro). El aliado no los ve: son de otros aliados.
  const hermanos = p.compra_id
    ? check(await db.from("pedidos").select("id, folio, created_at, compra_id, aliado_id").eq("compra_id", p.compra_id).order("created_at").order("folio"), "la compra del pedido")
    : [];
  const aliadosCompra = hermanos.length > 1 ? check(await db.from("aliados").select("id, nombre, nombre_publico").in("id", [...new Set(hermanos.map((h) => h.aliado_id as string))]), "los aliados de la compra") : [];
  const kits = check(kitsR, "los kits del pedido");
  // Si la tabla de correos aún no existe (falta su SQL), el pedido se ve igual, solo sin correos.
  if (correosR.error) console.error("admin/pedidos: no se pudieron leer los correos", correosR.error.code);
  const verCorreos = veCorreoCliente(user.rol);
  const items = kits.length ? check(await db.from("pedido_items").select("kit_id, slug, nombre, precio_centavos, precio_aliado_centavos, cantidad").in("kit_id", kits.map((k) => k.id)), "las botellas del pedido") : [];
  const cobrado = veTotalCobrado(user.rol);
  const margen = veMargen(user.rol);
  const parte = veParteAliado(user.rol);
  const broker = p.modelo === "broker";
  // Comisión de Mercado Pago: la real del pago aprobado si ya se conoce; si no, la estimada al crear el pedido.
  const pagoReal = check(pagosR, "los pagos").find((x) => x.estado === "aprobado" && x.comision_proveedor_centavos !== null && x.proveedor === "mercadopago");
  return {
    id: p.id as string,
    folio: p.folio as string,
    creado: p.created_at as string,
    estado: p.estado as EstadoPedido,
    prueba: p.prueba as boolean,
    aliadoId: p.aliado_id as string,
    aliado: aliadoR.data ? etiquetaAliado(aliadoR.data) : "",
    cliente: {
      nombre: p.cliente_nombre as string,
      email: veCorreoCliente(user.rol) ? (p.cliente_email as string) : null,
      telefono: p.cliente_telefono as string,
      factura: p.factura as boolean,
      promos: p.promos as boolean,
    },
    envio: {
      calle: p.calle as string,
      colonia: p.colonia as string,
      codigoPostal: p.codigo_postal as string,
      ciudad: p.ciudad as string,
      estado: p.estado_mx as string,
      referencias: (p.referencias as string | null) ?? "",
      recibe: (p.recibe as string | null) ?? "",
      paqueteria: (p.paqueteria as string | null) ?? "",
      guia: (p.guia as string | null) ?? "",
      /** Una guía por caja (venta por botella). Vacío en pedidos de antes: se usa `guia`. */
      guias,
    },
    /** "botellas": venta por botella con envío propio; "kits": pedidos de antes, con el envío incluido. */
    venta: (p.venta === "botellas" ? "botellas" : "kits") as "botellas" | "kits",
    descorchador:
      (hermanos.length <= 1 || hermanos[0].id === p.id) &&
      (await pedidosConDescorchador([{ id: p.id as string, email: p.cliente_email as string, pagadoAt: (p.pagado_at as string | null) ?? null }]).catch(() => new Set<string>())).has(p.id as string),
    compra:
      user.rol === "aliado"
        ? []
        : hermanos
            .filter((h) => h.id !== p.id)
            .map((h) => {
              const a = aliadosCompra.find((x) => x.id === h.aliado_id);
              return { id: h.id as string, folio: h.folio as string, aliado: a ? etiquetaAliado(a) : "" };
            }),
    fechas: { pagado: p.pagado_at as string | null, enviado: p.enviado_at as string | null, entregado: p.entregado_at as string | null, cancelado: p.cancelado_at as string | null },
    motivoCancelacion: (p.motivo_cancelacion as string | null) ?? "",
    kits: kits.map((k) => ({
      id: k.id as string,
      grupo: k.grupo as string,
      // Lo que ve cada rol por kit: el precio cobrado o, para el aliado, la suma de sus precios acordados.
      total: cobrado ? (k.total_centavos as number) : items.filter((i) => i.kit_id === k.id).reduce((s, i) => s + ((i.precio_aliado_centavos as number | null) ?? 0) * (i.cantidad as number), 0),
      items: items
        .filter((i) => i.kit_id === k.id)
        .map((i) => ({
          slug: i.slug as string,
          nombre: i.nombre as string,
          precio: cobrado ? (i.precio_centavos as number) : null,
          precioAliado: parte ? ((i.precio_aliado_centavos as number | null) ?? null) : null,
          cantidad: i.cantidad as number,
        })),
    })),
    importes: {
      /** "broker": margen sobre precios acordados; "comision": pedidos anteriores con la comisión de 10 %. */
      modelo: (broker ? "broker" : "comision") as "broker" | "comision",
      subtotal: cobrado ? (p.subtotal_centavos as number) : null,
      /** Descuento por código (sale del margen de Viviendo Vino): admin y atención, como el total. */
      descuento: cobrado ? Number(p.descuento_centavos ?? 0) : 0,
      codigo: cobrado ? ((p.codigo as string | null) ?? null) : null,
      envio: p.envio_centavos as number,
      envioGratis: p.envio_gratis === true,
      /** Lo que recibe el aliado por el envío: lo que pagó el cliente o, si fue gratis, el apoyo. Admin y el aliado. */
      envioAliado: parte ? Number(p.envio_aliado_centavos ?? 0) : null,
      total: cobrado ? (p.total_centavos as number) : null,
      comisionBps: margen && !broker ? ((p.comision_bps as number | null) ?? null) : null,
      margen: margen ? (p.comision_centavos as number) : null,
      mp: margen ? ((pagoReal?.comision_proveedor_centavos as number | undefined) ?? (p.comision_mp_centavos as number | null) ?? null) : null,
      mpReal: Boolean(pagoReal),
      paraAliado: parte ? (p.aliado_centavos as number) : null,
    },
    eventos: check(eventosR, "el historial").map((e) => ({ id: String(e.id), at: e.created_at as string, tipo: e.tipo as string, estado: (e.estado as string | null) ?? null, detalle: (e.detalle as string | null) ?? "", quien: (e.usuario_nombre as string | null) ?? "" })),
    correos: (correosR.data ?? []).map((c) => ({
      id: String(c.id),
      at: c.created_at as string,
      tipo: c.tipo as TipoCorreo,
      para: c.para as "cliente" | "equipo",
      // El aliado ve que salió, no a qué correo.
      destinatario: verCorreos ? (c.destinatario as string) : "",
      ok: c.estado === "enviado",
      reenvio: c.reenvio as boolean,
    })),
    pagos: cobrado ? check(pagosR, "los pagos").map((x) => ({ id: x.id as string, at: x.created_at as string, proveedor: x.proveedor as string, referencia: (x.referencia as string | null) ?? "", estado: x.estado as string, monto: x.monto_centavos as number })) : [],
  };
}

// ---------- Finanzas ----------

export type TransferenciaFila = { id: string; fecha: string; monto: number; referencia: string; nota: string; prueba: boolean };

/** Finanzas de un aliado. El rol Aliado siempre recibe las suyas, aunque pida otro. */
export async function getFinanzas(user: AdminUser, aliadoPedido: string | null) {
  const db = supabaseAdmin();
  const aliados = check(await db.from("aliados").select("id, nombre, activo").order("nombre"), "los aliados");
  const visibles = user.rol === "aliado" ? aliados.filter((a) => a.id === user.aliadoId) : aliados;
  const aliado = visibles.find((a) => a.id === aliadoPedido) ?? visibles[0] ?? null;
  if (!aliado) return { aliados: [], aliado: null, resumen: resumenFinanzas([], []), ventas: [], transferencias: [] };

  const [pedidosR, transR] = await Promise.all([
    db
      .from("pedidos")
      .select("*")
      .eq("aliado_id", aliado.id)
      .order("created_at", { ascending: false })
      .limit(MAX_LISTA),
    db.from("transferencias").select("id, fecha, monto_centavos, referencia, nota, prueba").eq("aliado_id", aliado.id).order("fecha", { ascending: false }),
  ]);
  const ventas = check(pedidosR, "las ventas")
    .filter((p) => esVenta(p.estado))
    .map((p) => ({
      id: p.id as string,
      folio: p.folio as string,
      creado: p.created_at as string,
      entregado: (p.entregado_at as string | null) ?? null,
      estado: p.estado as EstadoPedido,
      prueba: p.prueba as boolean,
      kits: p.kits as number,
      botellas: p.venta === "botellas" && p.botellas ? Number(p.botellas) : Number(p.kits ?? 0) * 6,
      envioAliado: Number(p.envio_aliado_centavos ?? 0),
      gratis: p.envio_gratis === true,
      total: p.total_centavos as number,
      descuento: Number(p.descuento_centavos ?? 0),
      margen: p.comision_centavos as number,
      // Pedidos anteriores al modelo broker no guardaron la estimación: se calcula igual.
      mp: (p.comision_mp_centavos as number | null) ?? comisionMPEstimada(p.total_centavos as number),
      aliado: p.aliado_centavos as number,
    }));
  const esAliado = user.rol === "aliado";
  const transferencias: TransferenciaFila[] = check(transR, "las transferencias").map((t) => ({
    id: t.id,
    fecha: String(t.fecha).slice(0, 10), // AAAA-MM-DD
    monto: t.monto_centavos,
    referencia: t.referencia ?? "",
    nota: t.nota ?? "",
    prueba: t.prueba,
  }));
  return {
    aliados: visibles.map((a) => ({ id: a.id as string, nombre: a.nombre as string })),
    aliado: { id: aliado.id as string, nombre: aliado.nombre as string },
    resumen: resumenFinanzas(ventas, transferencias.map((t) => ({ monto: t.monto }))),
    // El aliado no recibe el precio público ni el margen: solo lo suyo.
    ventas: esAliado ? ventas.map((v) => ({ ...v, total: 0, descuento: 0, margen: 0, mp: 0 })) : ventas,
    transferencias,
  };
}
