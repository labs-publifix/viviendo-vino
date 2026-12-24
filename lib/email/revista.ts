import "server-only";
import { TITULO_TOP100 } from "@/lib/top100/meta";
import { renderBrandEmail } from "./brand-layout";

// Correo con la revista "Los 100 de Rafa 2026" que alguien pidió en el artículo. Es de servicio: no lleva baja.
export function renderRevistaEmail(p: { pdfUrl: string; articuloUrl: string }) {
  const subject = "Tu revista: Los 100 de Rafa 2026";
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: "Cien vinos que Rafa probó en 2026 y recomienda para 2027. Aquí está tu PDF.",
    eyebrow: "Guía · Edición 2026",
    heading: TITULO_TOP100,
    paragraphs: [
      "Aquí está la revista que pediste: los cien vinos que Rafa probó en 2026, con sus notas de cata y con qué va cada uno.",
      "El enlace funciona durante 7 días. Descárgala y guárdala en tu celular.",
      "Diecinueve de esos vinos los puedes pedir en Viviendo Vino, desde una botella.",
      "Disfruta con moderación. Contenido solo para mayores de edad.",
    ],
    cta: { label: "Descargar la revista", url: p.pdfUrl },
    secondary: { label: "Ver la lista completa en el sitio", url: p.articuloUrl },
    reason: "Recibes este correo porque pediste esta revista en viviendovino.com.",
  });
  return { subject, html, text };
}
