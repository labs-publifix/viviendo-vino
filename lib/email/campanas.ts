import "server-only";
import { CONTACTO } from "@/lib/contacto";
import { SITE_URL } from "@/lib/site";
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
    name: "Cuatro para empezar (visual, a los 7 días)",
    audience: "not_purchased",
    subject: "Cuatro vinos para empezar, desde 1 botella",
    content: {
      preheader: "Una selección corta para tu primera botella, y Wine Scan para encontrar un vino parecido al que ya te gusta.",
      hero: { src: "/email/campana/rafa.jpg", alt: "Rafa Aguirre con una copa de vino blanco en una comida al aire libre", width: 1200, height: 800 },
      eyebrow: "Para la lista de espera",
      heading: "Cuatro vinos para empezar.",
      paragraphs: [
        "Hola:",
        "La semana pasada te contamos que en Viviendo Vino ya puedes pedir desde 1 botella. Te escribimos de nuevo porque estás en nuestra lista de espera, y esta vez queremos ayudarte a elegir.",
        "Si no sabes por dónde empezar, aquí van cuatro vinos de la selección de Rafa: uno para cada momento.",
      ],
      vinosTitulo: "Cuatro para empezar",
      vinos: [
        { titulo: "Tinto para diario", nombre: "Merlot Veneto IGT 2024", meta: "Suave, con frutos rojos maduros", precio: "{precio:merlot-veneto-igt-2024}", img: "/email/campana/merlot-veneto-igt-2024.jpg", url: `${SITE_URL}/vinos/merlot-veneto-igt-2024?${utm("cuatro-para-empezar")}` },
        { titulo: "Blanco fresco", nombre: "Pinot Grigio delle Venezie DOC 2024", meta: "Delicado, con manzana verde y pera", precio: "{precio:pinot-grigio-delle-venezie-doc-2024}", img: "/email/campana/pinot-grigio-delle-venezie-doc-2024.jpg", url: `${SITE_URL}/vinos/pinot-grigio-delle-venezie-doc-2024?${utm("cuatro-para-empezar")}` },
        { titulo: "Para brindar", nombre: "Prosecco DOC Brut Imperial", meta: "Burbuja fina, flores blancas y pera", precio: "{precio:prosecco-doc-spumante-brut-imperial}", img: "/email/campana/prosecco-doc-spumante-brut-imperial.jpg", url: `${SITE_URL}/vinos/prosecco-doc-spumante-brut-imperial?${utm("cuatro-para-empezar")}` },
        { titulo: "Para una gran cena", nombre: "Amarone della Valpolicella 2017", meta: "Intenso, con zarzamora, cereza y café", precio: "{precio:amarone-della-valpolicella-classico-docg-2017}", img: "/email/campana/amarone-della-valpolicella-classico-docg-2017.jpg", url: `${SITE_URL}/vinos/amarone-della-valpolicella-classico-docg-2017?${utm("cuatro-para-empezar")}` },
      ],
      pasosTitulo: "Así funciona ahora",
      pasos: [
        { titulo: "Elige botella por botella", texto: "Desde 1 botella. Mezcla tintos, blancos y espumosos como quieras." },
        { titulo: "Escucha a Rafa", texto: "En la ficha de cada vino te cuenta en menos de un minuto por qué lo eligió." },
        { titulo: "Paga una vez y recíbelo en casa", texto: "Envío gratis desde $2,000 por selección. Llega en hasta 7 días hábiles." },
      ],
      extrasTitulo: "Descubre más en la tienda",
      extras: [
        { etiqueta: "Nuevo · Wine Scan", titulo: "¿Te gustó un vino? Escanea su etiqueta.", texto: "Toma una foto de la etiqueta de cualquier vino, en un restaurante o en casa, y te sugerimos uno parecido de nuestras selecciones.", label: "Probar Wine Scan", url: `${SITE_URL}/wine-scan?${utm("cuatro-para-empezar")}` },
        { etiqueta: "Quiz", titulo: "¿No sabes por dónde empezar?", texto: "Dinos qué plan tienes y qué habrá en la mesa, y te decimos qué botella llevar. Son cinco toques.", label: "Hacer el quiz", url: `${SITE_URL}/quiz?${utm("cuatro-para-empezar")}` },
        { etiqueta: "Blog", titulo: "Historias de cada botella", texto: "Qué vino regalar en Navidad, cuántas botellas comprar para tu cena y la historia de cada vino de la selección.", label: "Leer el blog", url: `${SITE_URL}/blog?${utm("cuatro-para-empezar")}` },
      ],
      signature: "Salud, Rafa Aguirre y el equipo de Viviendo Vino",
      cta: { label: "Ver todos los vinos", url: `${SITE_URL}/vinos?${utm("cuatro-para-empezar")}` },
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
    .replace(PRECIO, (_, slug: string) => {
      const v = precios.porSlug[slug];
      if (!v) throw new Error(`Falta el precio de ${slug} (no está activo o no existe)`);
      return pesos(v);
    });
  return JSON.parse(json);
}

export function renderCampana(c: Campana, unsubscribeUrl: string, precios: PreciosCampana) {
  const { html, text } = renderBrandEmail({ ...conPrecios(c, precios), title: c.subject, unsubscribeUrl });
  return { subject: c.subject, html, text };
}
