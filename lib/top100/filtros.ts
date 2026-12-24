import type { Pais, Tipo, VinoTop } from "./datos.ts";

// Búsqueda, filtros y orden de la lista de los 100. Puro, con pruebas en tests/top100.test.mjs.

export type Orden = "lugar" | "puntaje" | "precioPlacer";
export type Filtros = { texto: string; pais: Pais | ""; tipo: Tipo | ""; tienda: boolean; orden: Orden };
export const SIN_FILTROS: Filtros = { texto: "", pais: "", tipo: "", tienda: false, orden: "lugar" };

export const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const pajar = (v: VinoTop) => normalizar([v.nombre, v.productor, v.anada ?? "", v.pais, v.region, v.tipo, v.vaCon].join(" "));

/** Cuántos filtros están puestos (sin contar búsqueda ni orden). */
export const activos = (f: Filtros) => Number(Boolean(f.pais)) + Number(Boolean(f.tipo)) + Number(f.tienda);

export function filtrar(lista: readonly VinoTop[], f: Filtros, enTienda: (v: VinoTop) => boolean = (v) => v.slug !== null): VinoTop[] {
  const palabras = normalizar(f.texto).split(/\s+/).filter(Boolean);
  const r = lista.filter((v) => {
    if (f.pais && v.pais !== f.pais) return false;
    if (f.tipo && v.tipo !== f.tipo) return false;
    if (f.tienda && !enTienda(v)) return false;
    if (palabras.length === 0) return true;
    const p = pajar(v);
    return palabras.every((w) => p.includes(w));
  });
  // Empates por lugar; los que no tienen nota de precio-placer van al final.
  return r.sort((a, b) => {
    if (f.orden === "puntaje") return b.puntaje - a.puntaje || a.lugar - b.lugar;
    if (f.orden === "precioPlacer") return (b.precioPlacer ?? -1) - (a.precioPlacer ?? -1) || a.lugar - b.lugar;
    return a.lugar - b.lugar;
  });
}
