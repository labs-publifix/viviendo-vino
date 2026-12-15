import { useSyncExternalStore } from "react";
import { carritoTrasEscuchar } from "@/lib/audio/medicion";
import { evento } from "@/lib/analytics";
import { olvidarCarrito } from "./medicion";
import { botellas, cantidadDe, desdeKits, fijarCantidad, juntar, MAX_BOTELLAS, type Linea } from "./lineas";

// Carrito por botella (15 dic 2026), guardado en el navegador (localStorage). Si el navegador no deja guardar (modo
// privado, almacenamiento lleno o bloqueado), sigue en memoria mientras la pestaña esté abierta. Aquí solo viven slugs
// y cantidades: precios, envíos y existencias los pone siempre el servidor.
// Los carritos guardados con el formato de kits (vv_carrito_v1) se convierten solos, sin perder botellas.

export type { Linea };
type State = { lineas: Linea[] };

const KEY = "vv_carrito_v2";
const KEY_KITS = "vv_carrito_v1";
const EMPTY: State = { lineas: [] };
/** Una sola línea puede llevar hasta el tope de la compra; el servidor revisa el total y las existencias. */
const MAX_LINEA = MAX_BOTELLAS;

let state: State = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

const esLinea = (i: unknown): i is Linea =>
  !!i && typeof (i as Linea).slug === "string" && /^[a-z0-9-]{1,120}$/.test((i as Linea).slug) && Number.isInteger((i as Linea).quantity) && (i as Linea).quantity > 0;

function parse(raw: string | null): State {
  if (!raw) return EMPTY;
  try {
    const data = JSON.parse(raw);
    const lineas = Array.isArray(data?.lineas) ? data.lineas.filter(esLinea).map((l: Linea) => ({ slug: l.slug, quantity: Math.min(l.quantity, MAX_LINEA) })) : [];
    return { lineas: juntar(lineas).slice(0, 48) };
  } catch {
    return EMPTY;
  }
}

/** Carrito viejo (kits de 6) → botellas sueltas. Los kits a medio armar no estaban en el carrito y no se pasan. */
function desdeFormatoKits(raw: string | null): State | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const kits = Array.isArray(data?.kits) ? data.kits.filter((k: { items?: unknown }) => Array.isArray(k?.items)) : [];
    const lineas = desdeKits(kits.map((k: { items: unknown[] }) => ({ items: k.items.filter(esLinea) })));
    return { lineas };
  } catch {
    return null;
  }
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      state = parse(raw);
      return;
    }
    const viejo = desdeFormatoKits(window.localStorage.getItem(KEY_KITS));
    if (viejo) {
      state = viejo;
      window.localStorage.setItem(KEY, JSON.stringify(viejo));
      window.localStorage.removeItem(KEY_KITS);
    }
  } catch {
    state = EMPTY;
  }
}

function save(next: State) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Sin almacenamiento: el estado sigue en memoria.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  // Otra pestaña cambió el carrito.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    state = parse(e.newValue);
    listeners.forEach((l) => l());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot() {
  load();
  return state;
}
const getServerSnapshot = () => EMPTY;

/** Estado del carrito; en el servidor y en el primer render es el carrito vacío. */
export function useCart(): State & { botellas: number } {
  const s = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { ...s, botellas: botellas(s.lineas) };
}

export type Agregado = { ok: true; botellas: number } | { ok: false; reason: "full"; caben: number } | { ok: false; reason: "no-stock"; left: number };

/** Aviso "Agregaste…" (AvisoCarrito). Lo escucha el aviso flotante de la tienda. */
export const EVENTO_AGREGADO = "vv:agregado";
export type DetalleAgregado = { nombre: string; cantidad: number; botellas: number };

function avisar(detalle: DetalleAgregado) {
  try {
    window.dispatchEvent(new CustomEvent<DetalleAgregado>(EVENTO_AGREGADO, { detail: detalle }));
  } catch {
    // Sin aviso: el contador del carrito ya cambió.
  }
}

export const cart = {
  getState(): State {
    return getSnapshot();
  },
  /**
   * Agrega `n` botellas de un vino. `stock`: botellas disponibles que conoce la página (si las conoce). El tope de la
   * compra y las existencias los vuelve a revisar el servidor.
   */
  agregar(slug: string, n: number, info: { nombre: string; stock?: number | null }): Agregado {
    const s = getSnapshot();
    const total = botellas(s.lineas);
    if (total + n > MAX_BOTELLAS) return { ok: false, reason: "full", caben: Math.max(0, MAX_BOTELLAS - total) };
    const ya = cantidadDe(s.lineas, slug);
    if (typeof info.stock === "number" && ya + n > info.stock) return { ok: false, reason: "no-stock", left: info.stock };
    save({ lineas: fijarCantidad(s.lineas, slug, ya + n) });
    evento("add_to_cart", { currency: "MXN", items: [{ item_id: slug, quantity: n }] });
    avisar({ nombre: info.nombre, cantidad: n, botellas: total + n });
    carritoTrasEscuchar([slug]);
    return { ok: true, botellas: total + n };
  },
  /** Agrega varias botellas juntas (un kit prearmado o la caja del quiz). Todo o nada, respetando el tope. */
  agregarVarias(items: readonly Linea[], info: { nombre: string; origen: string }): Agregado {
    const s = getSnapshot();
    const n = botellas(items);
    const total = botellas(s.lineas);
    if (total + n > MAX_BOTELLAS) return { ok: false, reason: "full", caben: Math.max(0, MAX_BOTELLAS - total) };
    save({ lineas: juntar([...s.lineas, ...items]) });
    evento("add_to_cart", { currency: "MXN", items: items.map((i) => ({ item_id: i.slug, quantity: i.quantity })), kit: info.origen });
    avisar({ nombre: info.nombre, cantidad: n, botellas: total + n });
    carritoTrasEscuchar(items.map((i) => i.slug));
    return { ok: true, botellas: total + n };
  },
  /** Cambia la cantidad de un vino del carrito (0 lo quita). */
  fijar(slug: string, cantidad: number) {
    const s = getSnapshot();
    const otras = botellas(s.lineas) - cantidadDe(s.lineas, slug);
    const q = Math.max(0, Math.min(cantidad, MAX_BOTELLAS - otras));
    save({ lineas: fijarCantidad(s.lineas, slug, q) });
  },
  quitar(slug: string) {
    const s = getSnapshot();
    save({ lineas: s.lineas.filter((l) => l.slug !== slug) });
  },
  /** Vacía el carrito (después de un pago aprobado). El siguiente carrito se mide como uno nuevo. */
  clear() {
    save(EMPTY);
    olvidarCarrito();
  },
};
