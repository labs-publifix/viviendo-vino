import { imagenOg, fotoOg, OG_SIZE, OG_TYPE } from "@/lib/og/plantilla";

// Imagen para compartir de esta sección (lib/og/plantilla.tsx). Sin precios.
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Vinos de Viviendo Vino para armar tu kit";

export default async function Image() {
  return imagenOg({ variante: "foto", foto: await fotoOg("vinos.jpg"), etiqueta: "Los vinos", titulo: "Vinos de distintas regiones.", texto: "Blancos, rosados, tintos y espumosos. Desde 1 botella, con envío a todo México." });
}
