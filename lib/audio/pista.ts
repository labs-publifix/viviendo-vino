// Pista del reproductor a partir de un vino del catálogo. Sin "use client": la usan las tarjetas del servidor.

export type Pista = {
  slug: string;
  nombre: string;
  url: string;
  segundos: number;
  picos: number[];
  imagen: string | null;
  href: string;
};

export function pistaDe(w: { slug: string; name: string; imageUrl: string | null; audio?: { url: string; segundos: number; picos: number[] } | null }): Pista | null {
  if (!w.audio) return null;
  return { slug: w.slug, nombre: w.name, url: w.audio.url, segundos: w.audio.segundos, picos: w.audio.picos, imagen: w.imageUrl, href: `/vinos/${w.slug}` };
}
