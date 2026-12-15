// Carrito por botella (plan del 15 dic 2026): de 1 hasta el tope de botellas, de cualquier selección. Cada selección
// (un aliado) se convierte en un pedido y se envía aparte. Reglas puras, sin Next ni alias, para el navegador, el
// servidor (con precios de la base) y las pruebas (tests/lineas.test.mjs).

import type { KitItem, KitLine, KitWine } from "../kit/rules.ts";

/** Botellas de un vino en el carrito. Mismo formato que un renglón de kit. */
export type Linea = KitItem;

export const MAX_BOTELLAS = 24;

export type AddLinea =
  | { ok: true }
  | { ok: false; reason: "full" | "sold-out" | "unknown" }
  | { ok: false; reason: "no-stock"; left: number };

export const botellas = (lineas: readonly Linea[]) => lineas.reduce((s, l) => s + l.quantity, 0);
export const cantidadDe = (lineas: readonly Linea[], slug: string) => lineas.find((l) => l.slug === slug)?.quantity ?? 0;

/** ¿Caben `n` botellas más de este vino? Respeta el tope de la compra y las existencias. */
export function puedeAgregar(lineas: readonly Linea[], slug: string, wines: ReadonlyMap<string, KitWine>, n = 1, max = MAX_BOTELLAS): AddLinea {
  const w = wines.get(slug);
  if (!w) return { ok: false, reason: "unknown" };
  if (!w.available) return { ok: false, reason: "sold-out" };
  if (botellas(lineas) + n > max) return { ok: false, reason: "full" };
  if (typeof w.stock === "number" && cantidadDe(lineas, slug) + n > w.stock) return { ok: false, reason: "no-stock", left: w.stock };
  return { ok: true };
}

/** Agrega `n` botellas si caben; si no, devuelve el carrito igual. */
export function agregar(lineas: readonly Linea[], slug: string, wines: ReadonlyMap<string, KitWine>, n = 1, max = MAX_BOTELLAS): Linea[] {
  if (!puedeAgregar(lineas, slug, wines, n, max).ok) return [...lineas];
  return cantidadDe(lineas, slug) > 0 ? lineas.map((l) => (l.slug === slug ? { ...l, quantity: l.quantity + n } : l)) : [...lineas, { slug, quantity: n }];
}

/** Cambia la cantidad de un vino (0 lo quita). No valida existencias: eso lo hacen el carrito y el servidor. */
export function fijarCantidad(lineas: readonly Linea[], slug: string, cantidad: number): Linea[] {
  const q = Math.max(0, Math.floor(cantidad));
  if (q === 0) return lineas.filter((l) => l.slug !== slug);
  return cantidadDe(lineas, slug) > 0 ? lineas.map((l) => (l.slug === slug ? { ...l, quantity: q } : l)) : [...lineas, { slug, quantity: q }];
}

/** Junta renglones repetidos del mismo vino (conserva el orden de la primera aparición). */
export function juntar(lineas: readonly Linea[]): Linea[] {
  const out = new Map<string, number>();
  for (const l of lineas) out.set(l.slug, (out.get(l.slug) ?? 0) + l.quantity);
  return [...out].map(([slug, quantity]) => ({ slug, quantity }));
}

/** Carrito guardado con el formato de kits → botellas sueltas, sin perder ninguna. */
export function desdeKits(kits: readonly { items: readonly KitItem[] }[]): Linea[] {
  return juntar(kits.flatMap((k) => k.items));
}

export type GrupoValidado = { selection: string; lines: KitLine[]; botellas: number; subtotalCents: number };

export type LineasValidacion =
  | { ok: true; grupos: GrupoValidado[]; botellas: number; totalCents: number }
  | { ok: false; error: "empty" | "invalid-quantity" | "unknown-wine" | "sold-out" | "too-many"; message: string };

/**
 * Valida el carrito contra el catálogo y lo agrupa por selección (en el orden en que aparecen). Los precios salen de
 * `wines` (la base), nunca de lo que mande el navegador.
 */
export function validarLineas(lineas: readonly Linea[], wines: ReadonlyMap<string, KitWine>, max = MAX_BOTELLAS): LineasValidacion {
  if (!lineas.length) return { ok: false, error: "empty", message: "Tu carrito está vacío." };
  for (const l of lineas) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > max) return { ok: false, error: "invalid-quantity", message: "Una de las cantidades no es válida." };
  }
  const juntas = juntar(lineas);
  const total = botellas(juntas);
  if (total > max) return { ok: false, error: "too-many", message: `Puedes llevar hasta ${max} botellas por compra; tienes ${total}.` };

  const grupos = new Map<string, GrupoValidado>();
  for (const { slug, quantity } of juntas) {
    const w = wines.get(slug);
    if (!w) return { ok: false, error: "unknown-wine", message: "Uno de los vinos ya no está en el catálogo." };
    if (!w.available) return { ok: false, error: "sold-out", message: `${w.name} está agotado por ahora. Quítalo para continuar.` };
    const g = grupos.get(w.selection) ?? { selection: w.selection, lines: [], botellas: 0, subtotalCents: 0 };
    g.lines.push({ slug, name: w.name, quantity, priceCents: w.priceCents, subtotalCents: quantity * w.priceCents });
    g.botellas += quantity;
    g.subtotalCents += quantity * w.priceCents;
    grupos.set(w.selection, g);
  }
  const lista = [...grupos.values()];
  return { ok: true, grupos: lista, botellas: total, totalCents: lista.reduce((s, g) => s + g.subtotalCents, 0) };
}
