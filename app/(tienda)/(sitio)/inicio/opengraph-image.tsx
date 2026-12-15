import { imagenOg, fotoOg, OG_SIZE, OG_TYPE } from "@/lib/og/plantilla";

// Imagen para compartir de esta sección (lib/og/plantilla.tsx). Sin precios.
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Viviendo Vino: vino en línea desde 1 botella, con envío a todo México";

export default async function Image() {
  return imagenOg({ variante: "foto", foto: await fotoOg("inicio.jpg"), etiqueta: "Vino en línea", titulo: "Elige tus vinos, desde 1 botella.", texto: "De las selecciones que quieras, con envío a todo México." });
}
