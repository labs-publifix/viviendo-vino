import "server-only";
import { CONTACTO } from "@/lib/contacto";
import { textoEntrega } from "@/lib/envio/entrega";
import { SITE_URL } from "@/lib/site";
import { TOP100 } from "@/lib/top100/datos";
import { RUTA_TOP100 } from "@/lib/top100/meta";
import { renderBrandEmail, type BrandEmail } from "./brand-layout";

// Campañas a la lista de espera que se mandan una sola vez, a mano (no por fecha como la secuencia de lanzamiento).
// Solo a personas activas de waitlist_signups (sin baja), con su enlace de baja de un clic.

export type Campana = {
  /** Id corto; se guarda en waitlist_email_sends.step para que nadie la reciba dos veces. */
  id: "c1" | "c2";
  /** Nombre para el equipo. */
  name: string;
  /** "all": toda la lista activa · "not_purchased": solo quien todavía no compra. */
  audience: "all" | "not_purchased";
  subject: string;
  content: Omit<BrandEmail, "title" | "unsubscribeUrl">;
};

// Por qué lo recibe y quién lo manda (con domicilio, como piden las buenas prácticas de correo).
const RAZON = `Recibes este correo porque te registraste en la lista de espera de viviendovino.com. No te vamos a llenar la bandeja: si prefieres no recibir más noticias nuestras, date de baja con un clic. Viviendo Vino · ${CONTACTO.domicilio.texto}`;

const utm = (campana: string) => `utm_source=lista-de-espera&utm_medium=email&utm_campaign=${campana}`;

/** Tarjeta de un vino de la tienda que está en Los 100 de Rafa, con su lugar y puntaje tomados de la lista. */
function delTop100(slug: string, nombre: string, meta: string) {
  const v = TOP100.find((x) => x.slug === slug);
  if (!v) throw new Error(`${slug} no está en Los 100 de Rafa`);
  return { titulo: `N.º ${v.lugar} · ${v.puntaje} puntos`, nombre, meta, precio: `{precio:${slug}}`, img: `/email/campana/${slug}.jpg`, url: `${SITE_URL}/vinos/${slug}?${utm("navidad-top100")}` };
}

export const CAMPANAS: Campana[] = [
  {
    id: "c1",
    name: "Desde 1 botella",
    audience: "all",
    subject: "Ya puedes pedir desde 1 botella",
    content: {
      preheader: "Te escribimos porque te uniste a la lista de espera de Viviendo Vino. Lo nuevo en la tienda y un código para ti.",
      eyebrow: "Para la lista de espera",
      heading: "Ya puedes pedir desde 1 botella.",
      paragraphs: [
        "Hola:",
        "Hace unas semanas te registraste en la lista de espera de Viviendo Vino. Te escribimos por eso: este correo es solo para las personas que se apuntaron.",
        "Hoy tenemos una gran noticia: a partir de hoy puedes comprar en nuestra tienda desde 1 botella. Ya no tienes que armar una caja de 6. Eliges los vinos que quieras, de la selección que quieras, y los pagas juntos en un solo cobro.",
        "Y para celebrarlo con quienes nos esperaron, tienes un 10% de descuento en tu compra.",
      ],
      highlight: {
        label: "Tu código de la lista de espera",
        value: "LISTAVIP",
        sub: "10% de descuento · válido hasta el 31 de diciembre",
        note: "Escríbelo en el checkout o usa el botón de abajo",
      },
      highlightDespues: true,
      closing: [
        "Hay botellas desde {desde}, y si juntas $2,000 o más de una misma selección, el envío es gratis. En la ficha de cada vino, además, puedes escuchar a Rafa contarte en menos de un minuto por qué lo eligió.",
        "¿No sabes cuál elegir? Toma una foto de la etiqueta de un vino que te gustó con Wine Scan y te sugerimos uno parecido. O contesta nuestro quiz de 90 segundos.",
        "Si es para Navidad o Año Nuevo, pide con tiempo: el envío tarda hasta 7 días hábiles.",
      ],
      cta: { label: "Usar mi 10% de descuento", url: `${SITE_URL}/promo/LISTAVIP?${utm("desde-1-botella")}` },
      secondary: { label: "Ver todos los vinos", url: `${SITE_URL}/vinos?${utm("desde-1-botella")}` },
      signature: "Salud, Rafa Aguirre y el equipo de Viviendo Vino",
      reason:
        RAZON,
    },
  },
  {
    id: "c2",
    name: "Feliz Navidad + Los 100 de Rafa",
    audience: "not_purchased",
    subject: "Feliz Navidad. Te compartimos los 100 vinos de Rafa",
    content: {
      preheader: "Cien vinos que Rafa probó en 2026 y recomienda para 2027. La lista completa y la revista, para ti.",
      hero: { src: "/img/top100/og.jpg", alt: "Los 100 de Rafa 2026: portada de la guía con Rafa Aguirre y una copa de vino", width: 1200, height: 630 },
      eyebrow: "Feliz Navidad",
      heading: "Cien vinos para brindar contigo.",
      paragraphs: [
        "Hola:",
        "Hoy es Nochebuena y queremos desearte una feliz Navidad, con buena mesa y con la gente que quieres. Gracias por estar en la lista de espera de Viviendo Vino.",
        "También queremos compartirte algo que acabamos de publicar: Los 100 de Rafa 2026. Son los cien vinos que Rafa Aguirre probó este año y recomienda para 2027, con su puntaje, sus notas de cata y con qué va cada uno.",
        "Puedes ver la lista completa en el sitio o descargar la revista en PDF. Como ya eres parte de la lista de espera, la tuya se descarga directo, sin formularios.",
      ],
      cta: { label: "Ver los 100 de Rafa", url: `${SITE_URL}${RUTA_TOP100}?${utm("navidad-top100")}` },
      ctaArriba: true,
      ctaContorno: { label: "Descargar la revista en PDF", url: "{pdf}" },
      vinosTitulo: "De la lista, en nuestra tienda",
      vinos: [
        delTop100("amarone-della-valpolicella-classico-docg-2017", "Amarone della Valpolicella 2017", "Intenso, para una gran cena"),
        delTop100("prosecco-doc-spumante-brut-imperial", "Prosecco DOC Brut Imperial", "Burbuja fina, para brindar"),
        delTop100("merlot-veneto-igt-2024", "Merlot Veneto IGT 2024", "Suave, con frutos rojos maduros"),
        delTop100("pinot-grigio-delle-venezie-doc-2024", "Pinot Grigio delle Venezie DOC 2024", "Fresco, con manzana verde y pera"),
      ],
      closing: [
        "Puedes pedir desde 1 botella, y tu código LISTAVIP sigue activo: 10% de descuento hasta el 31 de diciembre. Si pides hoy, tu vino llega {entrega}.",
        "Que tengas una muy feliz Navidad.",
      ],
      signature: "Salud, Rafa Aguirre y el equipo de Viviendo Vino",
      secondary: { label: "Ver todos los vinos de la tienda", url: `${SITE_URL}/vinos?${utm("navidad-top100")}` },
      reason:
        RAZON,
    },
  },
];

export function campana(id: string): Campana | undefined {
  return CAMPANAS.find((c) => c.id === id);
}

/** Precios de la tienda al momento de enviar, en centavos: el más bajo de los vinos activos y el de cada vino citado. */
export type PreciosCampana = { desdeCentavos: number; porSlug: Record<string, number> };

const pesos = (centavos: number) => `$${Math.round(centavos / 100).toLocaleString("en-US")}`;
const PRECIO = /\{precio:([a-z0-9-]+)\}/g;

/** Slugs cuyos precios necesita la campaña (para leerlos de la base antes de enviar). */
export function slugsConPrecio(c: Campana): string[] {
  return [...JSON.stringify(c.content).matchAll(PRECIO)].map((m) => m[1]);
}

/** Pone los precios reales en el texto. Si falta uno, falla: nunca sale un correo con un precio inventado. */
function conPrecios(c: Campana, precios: PreciosCampana): Campana["content"] {
  if (!precios.desdeCentavos) throw new Error("Falta el precio más bajo de la tienda");
  const json = JSON.stringify(c.content)
    .replaceAll("{desde}", pesos(precios.desdeCentavos))
    .replaceAll("{entrega}", textoEntrega(new Date()))
    .replace(PRECIO, (_, slug: string) => {
      const v = precios.porSlug[slug];
      if (!v) throw new Error(`Falta el precio de ${slug} (no está activo o no existe)`);
      return pesos(v);
    });
  return JSON.parse(json);
}

export function renderCampana(c: Campana, unsubscribeUrl: string, precios: PreciosCampana, pdfUrl: string) {
  const { ctaContorno, ...content } = conPrecios(c, precios);
  const contorno = ctaContorno && { ...ctaContorno, url: ctaContorno.url.replace("{pdf}", pdfUrl) };
  const { html, text } = renderBrandEmail({ ...content, ctaContorno: contorno, title: c.subject, unsubscribeUrl });
  return { subject: c.subject, html, text };
}
