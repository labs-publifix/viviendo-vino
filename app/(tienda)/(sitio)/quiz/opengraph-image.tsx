import { imagenOg, OG_SIZE, OG_TYPE } from "@/lib/og/plantilla";

// Imagen para compartir de esta sección (lib/og/plantilla.tsx). Sin precios.
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Quiz IA de Viviendo Vino: ¿qué vino va con tu plan?";

export default async function Image() {
  return imagenOg({ variante: "letras", tono: "acento", etiqueta: "Quiz IA", titulo: "¿Qué vino va con tu plan?", texto: "Dinos qué plan tienes y qué habrá en la mesa. Te decimos qué botella llevar.", lista: ["Cinco toques", "Un vino y dos alternativas", "Desde 1 botella"] });
}
