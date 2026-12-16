// Buscador de la tienda (16 dic 2026): reglas puras, sin red ni React, para el panel del encabezado y el catálogo.
// Encuentra un vino por nombre, uva, región, denominación, productor, tipo, selección o añada; sin importar acentos ni
// mayúsculas, con tolerancia a un error de dedo en palabras largas. Cada palabra de la búsqueda tiene que aparecer en
// algún dato del vino (así "tinto veneto" no muestra blancos del Véneto).

import { TYPE_LABELS, type Wine } from "../catalog/types.ts";

export type VinoBuscable = {
  slug: string;
  nombre: string;
  productor: string;
  tipo: "blanco" | "rosado" | "tinto" | "espumoso";
  tipoLabel: string;
  uva: string | null;
  region: string | null;
  denominacion: string | null;
  anada: number | null;
  seleccion: string;
  precioCentavos: number;
  imagen: string | null;
  disponible: boolean;
  audio: boolean;
  descripcion: string;
};

export type ArticuloBuscable = { slug: string; titulo: string; categoria: string; extracto: string };

export type IndiceBusqueda = { vinos: VinoBuscable[]; articulos: ArticuloBuscable[] };

/** "Véneto, ROSÉ" → "veneto, rose": sin acentos ni mayúsculas, para comparar. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

// Palabras que no ayudan a distinguir un vino de otro.
const VACIAS = new Set(["de", "del", "la", "el", "los", "las", "y", "o", "con", "un", "una", "para", "en", "vino", "vinos", "botella", "botellas"]);

// Cómo busca la gente un tipo de vino aunque no sea la palabra exacta.
const SINONIMOS_TIPO: Record<VinoBuscable["tipo"], string[]> = {
  tinto: ["tinto", "tintos", "rojo", "rojos"],
  blanco: ["blanco", "blancos"],
  rosado: ["rosado", "rosados", "rose", "roses", "rosa"],
  espumoso: ["espumoso", "espumosos", "espumante", "burbujas", "burbuja", "brut", "celebrar"],
};

/** Palabras de la búsqueda, ya normalizadas y sin las vacías. */
export function palabras(q: string): string[] {
  return normalizar(q)
    .split(/[^a-z0-9ñ]+/)
    .filter((p) => p.length > 0 && !VACIAS.has(p));
}

/** ¿`a` y `b` difieren en a lo más una letra (cambiada, sobrante o faltante)? */
function unaLetra(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let cambios = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++cambios > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return cambios + (a.length - i) + (b.length - j) <= 1;
}

type Campo = { texto: string; peso: number; tolera: boolean };
const PESO_DESCRIPCION = 1;
const PESO_NOMBRE = 10;

function camposDe(v: VinoBuscable): Campo[] {
  return [
    { texto: normalizar(v.nombre), peso: PESO_NOMBRE, tolera: true },
    { texto: normalizar(v.uva ?? ""), peso: 8, tolera: true },
    { texto: normalizar(v.denominacion ?? ""), peso: 6, tolera: true },
    { texto: normalizar(v.region ?? ""), peso: 6, tolera: true },
    { texto: normalizar(v.productor), peso: 5, tolera: true },
    { texto: SINONIMOS_TIPO[v.tipo].join(" "), peso: 5, tolera: false },
    { texto: normalizar(v.seleccion), peso: 4, tolera: false },
    { texto: v.anada ? String(v.anada) : "", peso: 4, tolera: false },
    { texto: normalizar(v.descripcion), peso: PESO_DESCRIPCION, tolera: false },
  ];
}

const PALABRAS_TIPO = new Set(Object.values(SINONIMOS_TIPO).flat());
// "rosado" también encuentra un espumoso llamado "Rosé": la palabra de tipo se busca con sus sinónimos en el nombre.
const GRUPO_TIPO = new Map(Object.values(SINONIMOS_TIPO).flatMap((g) => g.map((w) => [w, g] as const)));

/** Puntos de una palabra en un campo: palabra que empieza así > aparece dentro > difiere en una letra. */
function puntosPalabra(p: string, campos: Campo[]): number {
  let mejor = 0;
  for (const c of campos) {
    if (!c.texto) continue;
    // "blanco" busca vinos blancos, no tintos que dicen "frutos blancos" en su descripción.
    if (c.peso === PESO_DESCRIPCION && PALABRAS_TIPO.has(p)) continue;
    const words = c.texto.split(/[^a-z0-9ñ]+/);
    let pts = 0;
    const grupo = c.peso === PESO_NOMBRE ? GRUPO_TIPO.get(p) : undefined;
    if (words.some((w) => w.startsWith(p))) pts = c.peso;
    else if (grupo && words.some((w) => grupo.includes(w))) pts = c.peso * 0.8;
    else if (p.length >= 3 && c.texto.includes(p)) pts = c.peso * 0.6;
    else if (c.tolera && p.length >= 5 && words.some((w) => w.length >= 4 && (unaLetra(p, w) || unaLetra(p, w.slice(0, p.length))))) pts = c.peso * 0.5;
    if (pts > mejor) mejor = pts;
  }
  return mejor;
}

/** Vinos que coinciden con la búsqueda, del más parecido al menos; los agotados al final. Sin palabras: ninguno. */
export function buscarVinos(vinos: VinoBuscable[], q: string, limite = Infinity): VinoBuscable[] {
  const ps = palabras(q);
  if (ps.length === 0) return [];
  const conPuntos = vinos.flatMap((v) => {
    const campos = camposDe(v);
    let total = 0;
    for (const p of ps) {
      const pts = puntosPalabra(p, campos);
      if (pts === 0) return [];
      total += pts;
    }
    return [{ v, total }];
  });
  return conPuntos
    .sort((a, b) => Number(b.v.disponible) - Number(a.v.disponible) || b.total - a.total || a.v.nombre.localeCompare(b.v.nombre, "es"))
    .slice(0, limite)
    .map((x) => x.v);
}

/** Artículos del blog cuyo título, categoría o extracto tienen todas las palabras. */
export function buscarArticulos(articulos: ArticuloBuscable[], q: string, limite = 3): ArticuloBuscable[] {
  const ps = palabras(q);
  if (ps.length === 0) return [];
  return articulos
    .flatMap((a) => {
      const titulo = normalizar(a.titulo);
      const resto = normalizar(`${a.categoria} ${a.extracto}`);
      let total = 0;
      for (const p of ps) {
        const pts = titulo.includes(p) ? 3 : resto.includes(p) ? 1 : 0;
        if (pts === 0) return [];
        total += pts;
      }
      return [{ a, total }];
    })
    .sort((x, y) => y.total - x.total)
    .slice(0, limite)
    .map((x) => x.a);
}

/** Atajos para el buscador vacío: las uvas y regiones con más vinos (sin repetir), para tocar y buscar. */
export function sugerencias(vinos: VinoBuscable[], cuantas = 6): string[] {
  const cuenta = new Map<string, { texto: string; n: number }>();
  const sumar = (texto: string | null) => {
    if (!texto) return;
    for (const parte of texto.split(/[,/]| y /)) {
      const t = parte.trim();
      if (t.length < 3 || t.length > 22) continue;
      const k = normalizar(t);
      const prev = cuenta.get(k);
      cuenta.set(k, { texto: prev?.texto ?? t, n: (prev?.n ?? 0) + 1 });
    }
  };
  for (const v of vinos) {
    if (!v.disponible) continue;
    sumar(v.uva);
    sumar(v.region);
  }
  return [...cuenta.values()]
    .sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto, "es"))
    .slice(0, cuantas)
    .map((x) => x.texto);
}

/** Las uvas que Rafa eligió para el buscador vacío, en su orden. */
export const UVAS_SUGERIDAS = [
  "Chardonnay",
  "Cabernet Sauvignon",
  "Merlot",
  "Montepulciano",
  "Traminer",
  "Falanghina",
  "Soave",
  "Nebbiolo",
  "Sangiovese",
] as const;

/** Las uvas sugeridas que hoy encuentran al menos un vino (así nunca hay un atajo que no lleve a nada). */
export function uvasSugeridas(vinos: VinoBuscable[]): string[] {
  return UVAS_SUGERIDAS.filter((u) => buscarVinos(vinos, u, 1).length > 0);
}

/** Un vino del catálogo, en la forma que usa el buscador (solo datos que la tienda ya muestra). */
export function aBuscable(w: Wine): VinoBuscable {
  return {
    slug: w.slug,
    nombre: w.name,
    productor: w.producer,
    tipo: w.type,
    tipoLabel: TYPE_LABELS[w.type],
    uva: w.grape,
    region: w.region,
    denominacion: w.appellation,
    anada: w.vintage,
    seleccion: w.selectionName,
    precioCentavos: w.priceCents,
    imagen: w.imageUrl,
    disponible: w.available,
    audio: Boolean(w.audio),
    descripcion: w.description,
  };
}
