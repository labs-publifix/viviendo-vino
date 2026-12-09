import "server-only";
import { formatMXN } from "@/lib/money";
import { CONTACTO as CONTACTO_SITIO } from "@/lib/contacto";
import { SITE_URL } from "@/lib/site";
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
  guia: string;
  /** Texto de entrega del aliado ("Sale en 2 días hábiles desde Córdoba"), si lo tiene. */
  plazo: string;
  /** Lleva el descorchador de regalo de la lista de espera (lib/lista/regalo-rules.ts). */
  descorchador?: boolean;
  /** Compra de varias selecciones (un pedido por aliado): nombre y folio de cada una. */
  selecciones?: { nombre: string; folio: string }[];
  /** El cliente pidió factura en el checkout: se le pide su Constancia de Situación Fiscal. */
  factura?: boolean;
};

const FACTURA = `Pediste factura: para emitirla, envíanos tu Constancia de Situación Fiscal (CSF) a ${CONTACTO} con tu número de pedido.`;

const DESCORCHADOR_CLIENTE = "Y como te apuntaste en la lista de espera, tu descorchador Viviendo Vino de regalo va en esta caja.";
const DESCORCHADOR_EQUIPO = "Este pedido lleva descorchador Viviendo Vino de regalo (lista de espera): inclúyelo en la caja.";

const asunto = (p: PedidoCorreo, texto: string) => `${p.prueba ? "[Prueba] " : ""}${texto}`;
const primerNombre = (nombre: string) => nombre.replace(/\(prueba\)/i, "").trim().split(/\s+/)[0] || "";
const varias = (p: PedidoCorreo) => (p.selecciones?.length ?? 0) > 1;
const botellas = (p: PedidoCorreo) =>
  p.kits.flatMap((k, i) => k.items.map((it) => `${varias(p) ? `${k.grupo} · ` : p.kits.length > 1 ? `Kit ${i + 1} · ` : ""}${it.cantidad} × ${it.nombre}`));
const listaSelecciones = (p: PedidoCorreo) => {
  const t = (p.selecciones ?? []).map((x) => `${x.nombre} (pedido ${x.folio})`);
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} y ${t[t.length - 1]}` : (t[0] ?? "");
};
const resumenKits = (p: PedidoCorreo) => `${p.kits.length} ${p.kits.length === 1 ? "kit" : "kits"} de 6 botellas`;

const RAZON_CLIENTE = "Recibes este correo porque hiciste un pedido en viviendovino.com.";
const DUDAS = `¿Dudas sobre tu pedido? Responde a este correo o escríbenos a ${CONTACTO} con tu número de pedido.`;

export function renderPedidoConfirmado(p: PedidoCorreo) {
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
      ...(varias(p)
        ? [`Tu compra llega en ${p.selecciones!.length} cajas, una por selección: ${listaSelecciones(p)}. Cada una sale por separado, con su propia paquetería y número de guía.`]
        : []),
      ...(p.descorchador ? [varias(p) ? DESCORCHADOR_CLIENTE.replace("en esta caja", `en la caja del pedido ${p.selecciones![0].folio}`) : DESCORCHADOR_CLIENTE] : []),
      `${varias(p) ? "Las enviamos" : "La enviamos"} a ${p.envio.recibe ? `${p.envio.recibe}, ` : ""}${p.envio.calle}, ${p.envio.colonia}, CP ${p.envio.codigoPostal}, ${p.envio.ciudad}, ${p.envio.estado}.`,
      ...(p.plazo ? [p.plazo.endsWith(".") ? p.plazo : `${p.plazo}.`] : []),
      ...(p.factura ? [FACTURA] : []),
      varias(p)
        ? "Cuando salga cada caja te mandamos un correo con su paquetería y su número de guía para rastrearla."
        : "Cuando salga te mandamos otro correo con la paquetería y el número de guía para rastrearla.",
      DUDAS,
    ],
    items: botellas(p),
    cta: { label: "Ver más vinos", url: `${SITE_URL}/vinos` },
    reason: RAZON_CLIENTE,
  });
  return { subject, html, text };
}

export function renderPedidoEnviado(p: PedidoCorreo) {
  const subject = asunto(p, `Tu pedido ${p.folio} va en camino`);
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: `Salió con ${p.paqueteria}. Guía ${p.guia}.`,
    eyebrow: "Va en camino",
    heading: "Tu caja ya salió",
    highlight: { label: p.paqueteria, value: p.guia, sub: "Número de guía" },
    paragraphs: [
      `Tu pedido ${p.folio} ya va rumbo a ${p.envio.ciudad}, ${p.envio.estado}, con ${p.paqueteria}. Con el número de guía puedes darle seguimiento con la paquetería.`,
      "Solo vendemos a mayores de 18 años: quien reciba la caja debe serlo.",
      DUDAS,
    ],
    reason: RAZON_CLIENTE,
  });
  return { subject, html, text };
}

export function renderPedidoEntregado(p: PedidoCorreo) {
  const subject = asunto(p, `Tu pedido ${p.folio} fue entregado`);
  const nombre = primerNombre(p.cliente);
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: "Tu caja llegó. Que la disfrutes.",
    eyebrow: "Entregado",
    heading: nombre ? `¡Salud, ${nombre}!` : "¡Salud!",
    paragraphs: [
      `Tu pedido ${p.folio} ya fue entregado. Esperamos que disfrutes cada botella.`,
      "Guárdalas acostadas, lejos de la luz y del calor. Los blancos y espumosos van mejor fríos; los tintos, un poco más frescos que la temperatura de la casa.",
      `Si algo llegó mal, escríbenos a ${CONTACTO} con tu número de pedido y una foto de la caja y las botellas.`,
      "Evita el exceso. Venta solo a mayores de 18 años.",
    ],
    cta: { label: "Arma tu próximo kit", url: `${SITE_URL}/arma-tu-kit` },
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
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: `${resumenKits(p)} para ${p.envio.ciudad}, ${p.envio.estado}.`,
    eyebrow: "Panel · Pedidos",
    heading: "Nuevo pedido por preparar",
    // Sin montos: lo recibe también la gente del aliado, que no ve el precio público.
    highlight: { label: "Pedido", value: p.folio, sub: resumenKits(p), note: `Destino: ${p.envio.ciudad}, ${p.envio.estado}` },
    paragraphs: [
      ...(p.descorchador ? [DESCORCHADOR_EQUIPO] : []),
      "Ya está pagado. Ábrelo en el panel para ver la dirección completa y marcarlo como “Preparando” cuando empiecen a armar la caja.",
    ],
    items: botellas(p),
    cta: { label: "Ver el pedido en el panel", url: panelUrl },
    reason: "Recibes este aviso porque tienes acceso al panel de administración de viviendovino.com.",
  });
  return { subject, html, text };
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
