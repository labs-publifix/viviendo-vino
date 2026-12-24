// Cómo queda en la lista de suscriptores (waitlist_signups) quien descarga la revista. Puro, con pruebas.
// La lista mueve las campañas: solo entra a ellas quien aceptó novedades (consent). Pedir el PDF no es aceptarlas.

import { ORIGEN_TOP100 } from "./meta.ts";

/** Registro nuevo. */
export const altaRevista = (email: string, novedades: boolean, ahora: string) => ({
  email,
  source: ORIGEN_TOP100,
  consent: novedades,
  consent_at: novedades ? ahora : null,
});

/**
 * El correo ya estaba: cambia el origen y nada más. Si esta vez aceptó novedades, se registra el permiso y se quita la
 * baja anterior; si no las marcó, su permiso (o su baja) queda como estaba.
 */
export const cambioRevista = (novedades: boolean, ahora: string) =>
  novedades ? { source: ORIGEN_TOP100, consent: true, consent_at: ahora, unsubscribed_at: null } : { source: ORIGEN_TOP100 };

/** Llegó a la lista por la revista (no estaba en la lista de espera): sus correos no pueden hablarle de esa lista. */
export const llegoPorRevista = (r: { source: string | null; created_at: string }, listaCerradaMs: number) =>
  r.source === ORIGEN_TOP100 && Date.parse(r.created_at) >= listaCerradaMs;

/** El PDF a entregar: el del nombre esperado o, si no está, el primero de la lista (viene del más nuevo al más viejo). */
export const elegirPdf = (nombres: string[], esperado: string): string | null =>
  nombres.find((n) => n === esperado) ?? nombres.find((n) => /\.pdf$/i.test(n)) ?? null;
