import type { Wine } from "./types";

/** Cuántos vinos muestra la portada en "Vinos destacados". */
export const MAX_DESTACADOS = 8;

/**
 * Vinos de la portada: los que el administrador marcó (en el orden del catálogo), solo disponibles. Si no hay
 * ninguno marcado, se eligen solos: uno de cada tipo por turnos (tinto, blanco, rosado, espumoso…) para que la
 * portada muestre variedad. Nunca repite ni muestra agotados.
 */
export function vinosDestacados(wines: readonly Wine[], max = MAX_DESTACADOS): Wine[] {
  const disponibles = wines.filter((w) => w.available);
  const marcados = disponibles.filter((w) => w.featured);
  if (marcados.length > 0) return marcados.slice(0, max);
  const porTipo = new Map<string, Wine[]>();
  for (const w of disponibles) porTipo.set(w.category, [...(porTipo.get(w.category) ?? []), w]);
  const colas = [...porTipo.values()];
  const out: Wine[] = [];
  for (let i = 0; out.length < max && colas.some((c) => c.length > i); i++) {
    for (const c of colas) if (c[i] && out.length < max) out.push(c[i]);
  }
  return out;
}
