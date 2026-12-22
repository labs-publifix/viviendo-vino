import type { Wine } from "./types";

/** Cuántos vinos muestra la portada en "Vinos destacados". */
export const MAX_DESTACADOS = 8;
/** Una fila completa en escritorio: con menos marcados, se completa con otros vinos para no dejar huecos. */
export const MIN_DESTACADOS = 4;

/**
 * Vinos de la portada: los que el administrador marcó (en el orden del catálogo), solo disponibles y siempre
 * primero. Si son menos de MIN_DESTACADOS, se completa esa fila; si no hay ninguno marcado, se eligen solos: uno de cada tipo por turnos (tinto, blanco, rosado, espumoso…) para que la
 * portada muestre variedad. Nunca repite ni muestra agotados.
 */
export function vinosDestacados(wines: readonly Wine[], max = MAX_DESTACADOS): Wine[] {
  const disponibles = wines.filter((w) => w.available);
  const marcados = disponibles.filter((w) => w.featured);
  if (marcados.length >= MIN_DESTACADOS) return marcados.slice(0, max);
  const tope = marcados.length > 0 ? Math.min(MIN_DESTACADOS, max) : max;
  const porTipo = new Map<string, Wine[]>();
  for (const w of disponibles.filter((x) => !x.featured)) porTipo.set(w.category, [...(porTipo.get(w.category) ?? []), w]);
  const colas = [...porTipo.values()];
  const out: Wine[] = [...marcados].slice(0, tope);
  for (let i = 0; out.length < tope && colas.some((c) => c.length > i); i++) {
    for (const c of colas) if (c[i] && out.length < tope) out.push(c[i]);
  }
  return out;
}
