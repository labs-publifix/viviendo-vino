// Envío por selección (venta por botella, plan del 15 dic 2026). Reglas puras, sin Next ni alias, para usarlas igual en
// el navegador (carrito), el servidor (cobro con datos de la base) y las pruebas (tests/envio.test.mjs).
//
// - Cada selección (un aliado) se envía aparte, desde su bodega.
// - Si sus botellas suman el umbral o más (precio público, antes de descuentos), su envío es gratis para el cliente y
//   Viviendo Vino le paga al aliado un apoyo fijo (IVA incluido).
// - Si no, el cliente paga lo que dice la tabla de envío del aliado (o la estándar) según el número de botellas, y el
//   aliado recibe ese monto íntegro: él compra y genera las guías.

export type ConfigEnvio = {
  /** Subtotal de una selección desde el que su envío es gratis. */
  umbralCentavos: number;
  /** Lo que Viviendo Vino le paga al aliado por un envío gratis (IVA incluido). */
  apoyoCentavos: number;
  /** Tope de botellas por compra. */
  maxBotellas: number;
};

export const CONFIG_ENVIO_INICIAL: ConfigEnvio = { umbralCentavos: 200_000, apoyoCentavos: 20_000, maxBotellas: 24 };

/** Un escalón de la tabla: de la fila anterior + 1 hasta `hastaBotellas`, el cliente paga `cobroCentavos`. */
export type Tarifa = { hastaBotellas: number; cobroCentavos: number };

/**
 * Tabla estándar (Matriz de envíos, 15 dic 2026): una guía de Tres Guerras de 1 a 5 kg ($99 + IVA = $114.84) por cada
 * caja de hasta 3 botellas, redondeada a $115.
 */
export const TARIFA_ESTANDAR: Tarifa[] = [3, 6, 9, 12, 15, 18, 21, 24].map((hasta, i) => ({ hastaBotellas: hasta, cobroCentavos: 11_500 * (i + 1) }));

/** Escalones ordenados y sin repetidos (si se repite un tope, gana el último). */
export function ordenarTarifa(tabla: readonly Tarifa[]): Tarifa[] {
  const porTope = new Map<number, number>();
  for (const t of tabla) porTope.set(t.hastaBotellas, t.cobroCentavos);
  return [...porTope].map(([hastaBotellas, cobroCentavos]) => ({ hastaBotellas, cobroCentavos })).sort((a, b) => a.hastaBotellas - b.hastaBotellas);
}

/** Lo que paga el cliente por enviar `botellas` con esta tabla; null si la tabla no llega a ese número. */
export function cobroPorBotellas(botellas: number, tabla: readonly Tarifa[]): number | null {
  if (!Number.isInteger(botellas) || botellas < 1) return null;
  const fila = ordenarTarifa(tabla).find((t) => botellas <= t.hastaBotellas);
  return fila ? fila.cobroCentavos : null;
}

export type EnvioSeleccion = {
  gratis: boolean;
  /** Lo que el cliente paga de envío por esta selección (0 si es gratis). */
  clienteCentavos: number;
  /** Lo que recibe el aliado por el envío: lo que pagó el cliente, o el apoyo si es gratis. */
  aliadoCentavos: number;
  /** Lo que pone Viviendo Vino (el apoyo) cuando el envío es gratis; 0 si no. */
  apoyoCentavos: number;
  /** Cuánto le falta a la selección para el envío gratis (0 si ya lo tiene). */
  faltaCentavos: number;
};

export type ErrorEnvio = { ok: false; error: "sin-botellas" | "sin-tarifa" };

/** Envío de una selección: con su subtotal (precio público) y sus botellas, la configuración y su tabla. */
export function envioSeleccion(
  sel: { subtotalCentavos: number; botellas: number },
  config: ConfigEnvio,
  tabla: readonly Tarifa[],
): ({ ok: true } & EnvioSeleccion) | ErrorEnvio {
  if (!Number.isInteger(sel.botellas) || sel.botellas < 1) return { ok: false, error: "sin-botellas" };
  if (sel.subtotalCentavos >= config.umbralCentavos) {
    return { ok: true, gratis: true, clienteCentavos: 0, aliadoCentavos: config.apoyoCentavos, apoyoCentavos: config.apoyoCentavos, faltaCentavos: 0 };
  }
  const cobro = cobroPorBotellas(sel.botellas, tabla);
  if (cobro === null) return { ok: false, error: "sin-tarifa" };
  return { ok: true, gratis: false, clienteCentavos: cobro, aliadoCentavos: cobro, apoyoCentavos: 0, faltaCentavos: config.umbralCentavos - sel.subtotalCentavos };
}

/** Avance hacia el envío gratis, de 0 a 1 (para la barra del carrito). */
export function avanceEnvioGratis(subtotalCentavos: number, config: ConfigEnvio): number {
  if (config.umbralCentavos <= 0) return 1;
  return Math.max(0, Math.min(1, subtotalCentavos / config.umbralCentavos));
}

// ---------- Panel: validar una tabla capturada ----------

export type TarifaInput = { hasta: string; cobro: string };

/**
 * Tabla del formulario del panel → escalones. Reglas: topes enteros de 1 al máximo de botellas, sin repetir; cobros en
 * pesos (0 a 9,999.99); el último escalón cubre el máximo; un escalón con más botellas no cobra menos que uno con menos.
 */
export function validarTarifa(filas: readonly TarifaInput[], maxBotellas: number): { ok: true; tabla: Tarifa[] } | { ok: false; error: string } {
  const tabla: Tarifa[] = [];
  for (const f of filas) {
    if (!f.hasta.trim() && !f.cobro.trim()) continue;
    const hasta = /^\d{1,2}$/.test(f.hasta.trim()) ? Number(f.hasta.trim()) : NaN;
    if (!(hasta >= 1 && hasta <= maxBotellas)) return { ok: false, error: `Cada escalón va de 1 a ${maxBotellas} botellas.` };
    const s = f.cobro.replace(/[$\s,]/g, "");
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return { ok: false, error: "Escribe cada cobro en pesos (por ejemplo, 115)." };
    if (tabla.some((t) => t.hastaBotellas === hasta)) return { ok: false, error: `El escalón de ${hasta} botellas está repetido.` };
    tabla.push({ hastaBotellas: hasta, cobroCentavos: Math.round(Number(s) * 100) });
  }
  if (!tabla.length) return { ok: false, error: "Agrega al menos un escalón." };
  const orden = ordenarTarifa(tabla);
  if (orden[orden.length - 1].hastaBotellas < maxBotellas) return { ok: false, error: `El último escalón tiene que llegar a ${maxBotellas} botellas.` };
  for (let i = 1; i < orden.length; i++) {
    if (orden[i].cobroCentavos < orden[i - 1].cobroCentavos) return { ok: false, error: "Un escalón con más botellas no puede cobrar menos que uno con menos." };
  }
  return { ok: true, tabla: orden };
}
