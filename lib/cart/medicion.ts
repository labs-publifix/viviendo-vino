// Métricas de carrito en el navegador: un identificador al azar por carrito (localStorage), que se olvida al pagar.
// Los avisos salen sin esperar respuesta y nunca afectan la compra.

const KEY = "vv_carrito_id";
export type MomentoCarrito = "creado" | "carrito" | "checkout";

/** El identificador del carrito actual; con `crear`, lo inventa si aún no hay. */
export function carritoId(crear = false): string | null {
  try {
    let id = window.localStorage.getItem(KEY);
    if (!id && crear) {
      id = crypto.randomUUID();
      window.localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Después de un pago: el siguiente carrito es otro. */
export function olvidarCarrito() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento: no hay nada que olvidar */
  }
}

const enviados = new Set<string>();

/** Avisa un momento del carrito (una vez por página y carrito; la base ignora los repetidos). */
export function registrarMomento(tipo: MomentoCarrito, botellas: number) {
  const id = carritoId(true);
  if (!id || enviados.has(`${id}:${tipo}`)) return;
  enviados.add(`${id}:${tipo}`);
  void fetch("/api/carrito/evento", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, tipo, botellas: Math.min(botellas, 48) }),
    keepalive: true,
  }).catch(() => {});
}
