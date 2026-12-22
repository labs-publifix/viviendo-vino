import "server-only";
import { renderBrandEmail } from "./brand-layout";

// Correo de "Guarda tu perfil" del Quiz IA: resumen del perfil y de los vinos recomendados, enlace al resultado y la guía en
// PDF del perfil. Es un correo de servicio (lo pidió la persona): no lleva enlace de baja. El PDF va como enlace.

export function renderQuizProfileEmail(input: {
  perfil: string;
  frase: string;
  regalo: boolean;
  /** Un renglón por vino, ya con su precio. */
  vinos: string[];
  resultUrl: string;
  pdfUrl: string;
}) {
  const subject = input.regalo ? `El perfil para tu regalo: ${input.perfil}` : `Tu perfil de vino: ${input.perfil}`;
  const { html, text } = renderBrandEmail({
    title: subject,
    preheader: "Tu perfil, los vinos que van con tu plan y la guía en PDF.",
    eyebrow: "Quiz IA",
    heading: input.regalo ? "El perfil para tu regalo" : "Tu perfil de vino",
    highlight: { label: "Perfil", value: input.perfil, sub: input.frase },
    paragraphs: [
      input.vinos.length > 0
        ? "Estos son los vinos que elegimos para tu plan. Puedes comprar desde 1 botella, y en el enlace de tu resultado los agregas al carrito:"
        : "En el enlace de tu resultado puedes ver tu perfil.",
    ],
    items: input.vinos,
    cta: { label: "Descargar la guía de mi perfil", url: input.pdfUrl },
    secondary: { label: "Ver mi resultado", url: input.resultUrl },
    reason: "Recibes este correo porque guardaste tu perfil del quiz en viviendovino.com. Evita el exceso. Venta solo a mayores de 18 años.",
  });
  return { subject, html, text };
}
