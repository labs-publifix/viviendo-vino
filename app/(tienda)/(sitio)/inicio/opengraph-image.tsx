import { imagenOg, fotoOg, OG_SIZE, OG_TYPE } from "@/lib/og/plantilla";

// Imagen para compartir de esta sección (lib/og/plantilla.tsx). Sin precios.
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Viviendo Vino: vino en línea desde 1 botella, con envío a todo México";

export default async function Image() {
  return imagenOg({ variante: "foto", foto: await fotoOg("inicio.jpg"), etiqueta: "La selección de Rafa Aguirre", titulo: "Vinos que vale la pena descubrir.", texto: "De distintas regiones, desde 1 botella, con envío a todo México." });
}
