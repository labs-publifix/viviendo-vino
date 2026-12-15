import "server-only";
import { formatMXN, formatMXNExacto } from "@/lib/money";
import { CONTACTO as CONTACTO_SITIO } from "@/lib/contacto";
import { SITE_URL } from "@/lib/site";
import { etiquetaSeleccion } from "@/lib/seleccion";
import { renderBrandEmail } from "./brand-layout";

// Correos de pedido, con la plantilla de marca. Al cliente: confirmado, en camino y entregado (correos de
// servicio, sin enlace de baja). Al equipo: aviso de pedido por preparar, sin datos de contacto del cliente ni montos.
// Los pedidos de prueba llevan "[Prueba]" en el asunto.

export const CONTACTO = CONTACTO_SITIO.correo.texto;

export type PedidoCorreo = {
  id: string;
  folio: string;
  prueba: boolean;
  cliente: string;
  total: number;
  /** Descuento por código de campaña (0 si no usó). */
  descuento: number;
  codigo: string | null;
  kits: { grupo: string; items: { cantidad: number; nombre: string }[] }[];
  envio: { calle: string; colonia: string; codigoPostal: string; ciudad: string; estado: string; recibe: string };
  paqueteria: string;
  /** Guías del pedido (una por caja); `guia` es la principal, para pedidos de antes. */
  guia: string;
  guias?: string[];
  /** Texto de entrega del aliado ("Sale en 2 días hábiles desde Córdoba"), si lo tiene. */
  plazo: string;
  /** Lleva el descorchador de regalo de la lista de espera (lib/lista/regalo-rules.ts). */
  descorchador?: boolean;
  /** Compra de varias selecciones (un pedido por aliado): cada envío con sus botellas y su costo. */
  selecciones?: SeleccionCorreo[];
  /** El cliente pidió factura en el checkout: se le pide su Constancia de Situación Fiscal. */
  factura?: boolean;
  /** "botellas": venta por botella, con envío por selección. "kits": pedidos de antes, con envío incluido. */
  venta?: "botellas" | "kits";
  botellas?: number;
  subtotal?: number;
  /** Lo que pagó el cliente de envío (0 si fue gratis). */
  envioCobro?: number;
  envioGratis?: boolean;
  /** Lo que el aliado recibe por el envío: el cobro o el apoyo por envío gratis. */
  envioAliado?: number;
  /** Días de preparación del aliado y fecha de pago, para la fecha límite del aviso al equipo. */
  plazoDias?: number | null;
  pagadoAt?: string | null;
  /** Lugar de este pedido en su compra ("envío 1 de 2"). */
  envioN?: { n: number; de: number };
};

export type SeleccionCorreo = {
  nombre: string;
  folio: string;
  botellas?: number;
  envioCobro?: number;
  envioGratis?: boolean;
  plazo?: string;
  items?: { cantidad: number; nombre: string }[];
};

const FACTURA = `Pediste factura: para emitirla, envíanos tu Constancia de Situación Fiscal (CSF) a ${CONTACTO} con tu número de pedido.`;
const FIRMA = "Salud, Rafa Aguirre y el equipo de Viviendo Vino";

const DESCORCHADOR_CLIENTE = "Y como te apuntaste en la lista de espera, tu descorchador Viviendo Vino de regalo va en esta caja.";
const DESCORCHADOR_EQUIPO = "Este pedido lleva descorchador Viviendo Vino de regalo (lista de espera): inclúyelo en la caja.";

const asunto = (p: PedidoCorreo, texto: string) => `${p.prueba ? "[Prueba] " : ""}${texto}`;
const primerNombre = (nombre: string) => nombre.replace(/\(prueba\)/i, "").trim().split(/\s+/)[0] || "";
const varias = (p: PedidoCorreo) => (p.selecciones?.length ?? 0) > 1;
const porBotella = (p: PedidoCorreo) => p.venta === "botellas";
const nBotellas = (n: number) => `${n} ${n === 1 ? "botella" : "botellas"}`;
const lineas = (items: { cantidad: number; nombre: string }[]) => items.map((it) => `${it.cantidad} × ${it.nombre}`);
const botellas = (p: PedidoCorreo) =>
  p.kits.flatMap((k, i) => k.items.map((it) => `${varias(p) ? `${k.grupo} · ` : p.kits.length > 1 && !porBotella(p) ? `Kit ${i + 1} · ` : ""}${it.cantidad} × ${it.nombre}`));
const listaSelecciones = (p: PedidoCorreo) => {
  const t = (p.selecciones ?? []).map((x) => `${x.nombre} (pedido ${x.folio})`);
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} y ${t[t.length - 1]}` : (t[0] ?? "");
};
const resumenKits = (p: PedidoCorreo) =>
  porBotella(p) ? nBotellas(p.botellas ?? p.kits.reduce((t, k) => t + k.items.reduce((a, i) => a + i.cantidad, 0), 0)) : `${p.kits.length} ${p.kits.length === 1 ? "kit" : "kits"} de 6 botellas`;
const guiasDe = (p: PedidoCorreo) => (p.guias?.length ? p.guias : p.guia ? [p.guia] : []);
const costoEnvio = (gratis: boolean | undefined, cobro: number | undefined) => (gratis || !cobro ? "gratis" : formatMXN(cobro));
const conPunto = (t: string) => (t.endsWith(".") ? t : `${t}.`);

const RAZON_CLIENTE = "Recibes este correo porque hiciste un pedido en viviendovino.com.";
const DUDAS = `¿Dudas sobre tu pedido? Responde a este correo o escríbenos a ${CONTACTO} con tu número de pedido.`;

/** Los envíos de la compra (uno por selección), con sus botellas y su costo. */
function envios(p: PedidoCorreo): SeleccionCorreo[] {
  if (p.selecciones?.length) return p.selecciones;
  return [{ nombre: p.kits[0]?.grupo ?? "", folio: p.folio, botellas: p.botellas, envioCobro: p.envioCobro, envioGratis: p.envioGratis, plazo: p.plazo, items: p.kits.flatMap((k) => k.items) }];
}

export function renderPedidoConfirmado(p: PedidoCorreo) {
  if (!porBotella(p)) return renderPedidoConfirmadoKits(p);
  const subject = asunto(p, varias(p) ? `Recibimos tu compra: pedidos ${p.folio}` : `Recibimos tu pedido ${p.folio}`);
  const nombre = primerNombre(p.cliente);
  const lista = envios(p);
  const n = lista.length;
  const envioTotal = lista.reduce((t, x) => t + (x.envioGratis ? 0 : (x.envioCobro ?? 0)), 0);
  const todoGratis = envioTotal === 0;
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: `Tu pago quedó confirmado. ${resumenKits(p)}${n > 1 ? ` en ${n} envíos` : ""}${todoGratis ? ", con envío gratis" : ""}.`,
    eyebrow: "Pedido confirmado",
    heading: nombre ? `Gracias, ${nombre}` : "Gracias por tu compra",
    highlight: {
      label: varias(p) ? "Tu compra" : "Tu pedido",
      value: p.folio,
      sub: `Total ${formatMXN(p.total)}`,
      note: [todoGratis ? "Envío gratis" : `Envío ${formatMXN(envioTotal)}`, p.descuento > 0 && p.codigo ? `ahorraste ${formatMXN(p.descuento)} con ${p.codigo}` : ""].filter(Boolean).join(" · "),
    },
    paragraphs: [
      "Gracias por brindar con nosotros. Tu pago quedó confirmado y ya estamos preparando tus vinos.",
      ...(n > 1 ? [`Tu compra llega en ${n} envíos, uno por cada selección. Cada uno sale por separado y trae su propio número de guía.`] : []),
      ...(p.descorchador ? [n > 1 ? DESCORCHADOR_CLIENTE.replace("en esta caja", `en el envío del pedido ${lista[0].folio}`) : DESCORCHADOR_CLIENTE] : []),
    ],
    groups: lista.map((x, i) => ({
      title: `${n > 1 ? `Envío ${i + 1} de ${n} · ` : ""}${etiquetaSeleccion(x.nombre)}`,
      // El plazo del aliado solo cuando es un envío: con varios, no se detalla la logística de cada uno.
      meta: [`Pedido ${x.folio}`, x.botellas ? nBotellas(x.botellas) : "", `envío ${costoEnvio(x.envioGratis, x.envioCobro)}`, n === 1 ? (x.plazo ?? "") : ""].filter(Boolean).join(" · "),
      items: lineas(x.items ?? []),
    })),
    totals: [
      ...(p.subtotal ? [{ label: "Vinos", value: formatMXN(p.subtotal) }] : []),
      ...(p.descuento > 0 ? [{ label: p.codigo ? `Descuento (${p.codigo})` : "Descuento", value: `−${formatMXN(p.descuento)}` }] : []),
      { label: n > 1 ? `Envío (${n} envíos)` : "Envío", value: todoGratis ? "Gratis" : formatMXN(envioTotal) },
      { label: "Total", value: formatMXN(p.total) },
    ],
    // Lo práctico va después de la lista: dirección, factura, guías y dudas.
    closing: [
      `${n > 1 ? "Los enviamos" : "Lo enviamos"} a ${p.envio.recibe ? `${p.envio.recibe}, ` : ""}${p.envio.calle}, ${p.envio.colonia}, CP ${p.envio.codigoPostal}, ${p.envio.ciudad}, ${p.envio.estado}.`,
      ...(p.factura ? [FACTURA] : []),
      n > 1 ? "Cuando salga cada envío te escribimos con su paquetería y su número de guía para rastrearlo." : "Cuando salga te escribimos con la paquetería y el número de guía para rastrearlo.",
      DUDAS,
    ],
    signature: FIRMA,
    cta: { label: "Descubre más vinos", url: `${SITE_URL}/vinos` },
    reason: RAZON_CLIENTE,
  });
  return { subject, html, text };
}

/** Pedidos de antes (kits de 6 con envío incluido): se reenvían como se mandaron. */
function renderPedidoConfirmadoKits(p: PedidoCorreo) {
  const subject = asunto(p, varias(p) ? `Recibimos tu compra: pedidos ${p.folio}` : `Recibimos tu pedido ${p.folio}`);
  const nombre = primerNombre(p.cliente);
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: `Tu pago quedó confirmado. ${resumenKits(p)}, envío incluido.`,
    eyebrow: "Pedido confirmado",
    heading: nombre ? `Gracias, ${nombre}` : "Gracias por tu pedido",
    highlight: {
      label: varias(p) ? "Tus pedidos" : "Tu pedido",
      value: p.folio,
      sub: `Total ${formatMXN(p.total)}`,
      note: p.descuento > 0 && p.codigo ? `Envío incluido · ahorraste ${formatMXN(p.descuento)} con ${p.codigo}` : "Envío incluido",
    },
    paragraphs: [
      varias(p) ? "Tu pago quedó confirmado y ya estamos preparando tus cajas." : "Tu pago quedó confirmado y ya estamos preparando tu caja.",
      ...(varias(p) ? [`Tu compra llega en ${p.selecciones!.length} cajas, una por selección: ${listaSelecciones(p)}. Cada una sale por separado, con su propia paquetería y número de guía.`] : []),
      ...(p.descorchador ? [varias(p) ? DESCORCHADOR_CLIENTE.replace("en esta caja", `en la caja del pedido ${p.selecciones![0].folio}`) : DESCORCHADOR_CLIENTE] : []),
      `${varias(p) ? "Las enviamos" : "La enviamos"} a ${p.envio.recibe ? `${p.envio.recibe}, ` : ""}${p.envio.calle}, ${p.envio.colonia}, CP ${p.envio.codigoPostal}, ${p.envio.ciudad}, ${p.envio.estado}.`,
      ...(p.plazo ? [conPunto(p.plazo)] : []),
      ...(p.factura ? [FACTURA] : []),
      varias(p) ? "Cuando salga cada caja te mandamos un correo con su paquetería y su número de guía para rastrearla." : "Cuando salga te mandamos otro correo con la paquetería y el número de guía para rastrearla.",
      DUDAS,
    ],
    items: botellas(p),
    cta: { label: "Ver más vinos", url: `${SITE_URL}/vinos` },
    reason: RAZON_CLIENTE,
  });
  return { subject, html, text };
}

export function renderPedidoEnviado(p: PedidoCorreo) {
  const guias = guiasDe(p);
  const cajas = guias.length;
  const de = p.envioN && p.envioN.de > 1 ? p.envioN : null;
  const seleccion = p.kits[0]?.grupo ? etiquetaSeleccion(p.kits[0].grupo) : "";
  const subject = asunto(p, de ? `Tu envío ${de.n} de ${de.de} va en camino (pedido ${p.folio})` : `Tu pedido ${p.folio} va en camino`);
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: `Salió con ${p.paqueteria}. ${cajas > 1 ? `Guías ${guias.join(", ")}` : `Guía ${guias[0] ?? ""}`}.`,
    eyebrow: "Va en camino",
    heading: cajas > 1 ? "Tus cajas ya salieron" : "Tu caja ya salió",
    highlight: { label: p.paqueteria, value: guias.join(", "), sub: cajas > 1 ? `Números de guía · ${cajas} cajas, una guía por caja` : "Número de guía" },
    paragraphs: [
      `${de ? `El envío ${de.n} de ${de.de} de tu compra` : `Tu pedido ${p.folio}`}${seleccion && porBotella(p) ? `, ${seleccion},` : ""} ya va rumbo a ${p.envio.ciudad}, ${p.envio.estado}, con ${p.paqueteria}.${
        cajas > 1 ? ` Va en ${cajas} cajas: cada una tiene su guía y pueden llegar en días distintos.` : ""
      } Con el número de guía puedes darle seguimiento con la paquetería.`,
      ...(de ? ["El resto de tu compra sale por separado; te avisamos cuando salga cada envío."] : []),
      "Solo vendemos a mayores de 18 años: quien reciba la caja debe serlo.",
      DUDAS,
    ],
    reason: RAZON_CLIENTE,
  });
  return { subject, html, text };
}

export function renderPedidoEntregado(p: PedidoCorreo) {
  const de = p.envioN && p.envioN.de > 1 ? p.envioN : null;
  const subject = asunto(p, de ? `Tu envío ${de.n} de ${de.de} fue entregado (pedido ${p.folio})` : `Tu pedido ${p.folio} fue entregado`);
  const nombre = primerNombre(p.cliente);
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: "Tus vinos llegaron. Que los disfrutes.",
    eyebrow: "Entregado",
    heading: nombre ? `¡Salud, ${nombre}!` : "¡Salud!",
    paragraphs: [
      `${de ? `El envío ${de.n} de ${de.de} de tu compra (pedido ${p.folio})` : `Tu pedido ${p.folio}`} ya fue entregado. Esperamos que disfrutes cada botella y que la compartas.`,
      "Guárdalas acostadas, lejos de la luz y del calor. Los blancos y espumosos van mejor fríos; los tintos, un poco más frescos que la temperatura de la casa.",
      `Si algo llegó mal, escríbenos a ${CONTACTO} con tu número de pedido y una foto de la caja y las botellas.`,
      "Evita el exceso. Venta solo a mayores de 18 años.",
    ],
    signature: FIRMA,
    cta: { label: "Descubre tus próximos vinos", url: `${SITE_URL}/vinos` },
    reason: RAZON_CLIENTE,
  });
  return { subject, html, text };
}

/** Un pago que estaba en revisión no se aprobó: no se cobró nada y las botellas se liberaron. */
export function renderPagoRechazado(p: PedidoCorreo) {
  const subject = asunto(p, varias(p) ? `No se pudo completar el pago de tus pedidos ${p.folio}` : `No se pudo completar el pago de tu pedido ${p.folio}`);
  const nombre = primerNombre(p.cliente);
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: "Mercado Pago no aprobó el pago. No se hizo ningún cargo.",
    eyebrow: "Pago no aprobado",
    heading: nombre ? `${nombre}, tu pago no se aprobó` : "Tu pago no se aprobó",
    paragraphs: [
      "Mercado Pago revisó tu pago y no lo aprobó, así que no se hizo ningún cargo a tu tarjeta.",
      "Tu carrito sigue guardado en el navegador donde compraste. Puedes intentar de nuevo con otra tarjeta; si las botellas siguen disponibles, te las apartamos otra vez.",
      DUDAS,
    ],
    items: botellas(p),
    cta: { label: "Volver a intentar", url: `${SITE_URL}/checkout` },
    reason: RAZON_CLIENTE,
  });
  return { subject, html, text };
}

/** Aviso al equipo (admin, atención y la gente del aliado): hay un pedido pagado por preparar. */
export function renderNuevoPedidoEquipo(p: PedidoCorreo, panelUrl: string) {
  const subject = asunto(p, `Nuevo pedido por preparar: ${p.folio}${p.descorchador ? " · lleva descorchador" : ""}`);
  const limite = fechaLimite(p);
  const de = p.envioN && p.envioN.de > 1 ? p.envioN : null;
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: `${resumenKits(p)} para ${p.envio.ciudad}, ${p.envio.estado}.${limite ? ` Enviar a más tardar el ${limite}.` : ""}`,
    eyebrow: "Panel · Pedidos",
    heading: "Nuevo pedido por preparar",
    // Sin el precio público: lo recibe también la gente del aliado. Solo lo que le toca del envío.
    highlight: {
      label: "Pedido",
      value: p.folio,
      sub: `${resumenKits(p)} · ${p.envio.ciudad}, ${p.envio.estado}`,
      note: limite ? `Enviar a más tardar el ${limite}` : undefined,
    },
    paragraphs: [
      ...(p.descorchador ? [DESCORCHADOR_EQUIPO] : []),
      "Ya está pagado. Ábrelo en el panel para ver la dirección completa y marcarlo como “Preparando” cuando empiecen a armar la caja.",
      ...(porBotella(p)
        ? [
            p.envioGratis
              ? `El cliente tuvo envío gratis. Por las guías te corresponde un apoyo de ${formatMXNExacto(p.envioAliado ?? 0)} (va en tu saldo).`
              : `El cliente pagó ${formatMXN(p.envioCobro ?? 0)} de envío; ese monto completo va en tu saldo para las guías.`,
            "Si va en varias cajas, registra una guía por caja al marcarlo como enviado (sepáralas con coma).",
          ]
        : []),
      ...(de ? [`Es parte de una compra con ${de.de} selecciones: cada aliado envía lo suyo por separado.`] : []),
    ],
    items: botellas(p),
    cta: { label: "Ver el pedido en el panel", url: panelUrl },
    reason: "Recibes este aviso porque tienes acceso al panel de administración de viviendovino.com.",
  });
  return { subject, html, text };
}

const fechaLarga = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", weekday: "long", day: "numeric", month: "long" });

/** Fecha límite para enviar: el día del pago más los días de preparación del aliado (3 si no los tiene). */
export function fechaLimite(p: Pick<PedidoCorreo, "pagadoAt" | "plazoDias">): string | null {
  if (!p.pagadoAt) return null;
  const t = Date.parse(p.pagadoAt);
  if (Number.isNaN(t)) return null;
  return fechaLarga.format(t + (p.plazoDias ?? 3) * 86_400_000);
}

/**
 * Aviso interno (admin, atención y hola@): un cobro con tarjeta no se aprobó. Lleva los datos para darle seguimiento
 * al cliente; no lo recibe la gente de los aliados.
 */
export function renderCobroRechazadoEquipo(
  p: PedidoCorreo & { email: string; telefono: string },
  r: { motivo: string; codigo: string; estado: string },
  panelUrl: string,
) {
  const subject = asunto(p, `Cobro rechazado: ${p.folio} · ${formatMXN(p.total)}`);
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: `Mercado Pago no aprobó el cobro de ${formatMXN(p.total)}. Motivo: ${r.codigo}.`,
    eyebrow: "Panel · Pagos",
    heading: "Un cobro no se aprobó",
    highlight: { label: (p.selecciones?.length ?? 0) > 1 ? "Pedidos" : "Pedido", value: p.folio, sub: `Total ${formatMXN(p.total)}`, note: `Motivo: ${r.codigo}` },
    paragraphs: [
      `Lo que vio el cliente: “${r.motivo}”`,
      `Cliente: ${p.cliente} · ${p.email} · ${p.telefono}. Destino: ${p.envio.ciudad}, ${p.envio.estado}.`,
      `Estado en Mercado Pago: ${r.estado}. No se hizo ningún cargo. Si el cliente no lo vuelve a intentar, sus botellas se liberan solas al vencer el apartado.`,
    ],
    items: botellas(p),
    cta: { label: "Ver el pedido en el panel", url: panelUrl },
    reason: "Recibes este aviso porque eres parte del equipo de viviendovino.com.",
  });
  return { subject, html, text };
}
