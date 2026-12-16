import "server-only";
import { SITE_URL } from "@/lib/site";
import { renderBrandEmail, type BrandEmail } from "./brand-layout";

// Campañas a la lista de espera que se mandan una sola vez, a mano (no por fecha como la secuencia de lanzamiento).
// Solo a personas activas de waitlist_signups (sin baja), con su enlace de baja de un clic.

export type Campana = {
  /** Id corto; se guarda en waitlist_email_sends.step para que nadie la reciba dos veces. */
  id: "c1";
  /** Nombre para el equipo. */
  name: string;
  subject: string;
  content: Omit<BrandEmail, "title" | "unsubscribeUrl">;
};

const utm = (campana: string) => `utm_source=lista-de-espera&utm_medium=email&utm_campaign=${campana}`;

export const CAMPANAS: Campana[] = [
  {
    id: "c1",
    name: "Desde 1 botella",
    subject: "Ya puedes pedir desde 1 botella",
    content: {
      preheader: "Te escribimos porque te uniste a la lista de espera de Viviendo Vino. Esto es lo nuevo en la tienda.",
      eyebrow: "Para la lista de espera",
      heading: "Ya puedes pedir desde 1 botella.",
      paragraphs: [
        "Hola:",
        "Hace unas semanas te registraste en la lista de espera de Viviendo Vino. Te escribimos por eso: este correo es solo para las personas que se apuntaron.",
        "Hoy tenemos una gran noticia: a partir de hoy puedes comprar en nuestra tienda desde 1 botella. Ya no tienes que armar una caja de 6. Eliges los vinos que quieras, de la selección que quieras, y los pagas juntos en un solo cobro.",
      ],
      closing: [
        "Si juntas $2,000 o más de una misma selección, el envío es gratis. Y en la ficha de cada vino puedes escuchar a Rafa contarte, en menos de un minuto, por qué lo eligió.",
        "Si es para Navidad o Año Nuevo, pide con tiempo: el envío tarda hasta 7 días hábiles.",
      ],
      cta: { label: "Ver todos los vinos", url: `${SITE_URL}/vinos?${utm("desde-1-botella")}` },
      signature: "Salud, Rafa Aguirre y el equipo de Viviendo Vino",
      reason:
        "Recibes este correo porque te registraste en la lista de espera de viviendovino.com. No te vamos a llenar la bandeja: si prefieres no recibir más noticias nuestras, date de baja con un clic.",
    },
  },
];

export function campana(id: string): Campana | undefined {
  return CAMPANAS.find((c) => c.id === id);
}

export function renderCampana(c: Campana, unsubscribeUrl: string) {
  const { html, text } = renderBrandEmail({ ...c.content, title: c.subject, unsubscribeUrl });
  return { subject: c.subject, html, text };
}
