// Envío por selección (venta por botella, plan del 15 dic 2026). Reglas puras, sin Next ni alias, para usarlas igual en
// el navegador (carrito), el servidor (cobro con datos de la base) y las pruebas (tests/envio.test.mjs).
//
// - Cada selección (un aliado) se envía aparte, desde su bodega.
// - Si sus botellas suman el umbral o más (precio público, antes de descuentos), su envío es gratis para el cliente y
//   Viviendo Vino le paga al aliado un apoyo: un porcentaje del costo real de las guías (decisión del 15 dic 2026: 50 %).
// - Si no, el cliente paga lo que dice la tabla de envío del aliado (o la estándar) según el número de botellas, y el
//   aliado recibe ese monto íntegro: él compra y genera las guías.

export type ConfigEnvio = {
  /** Subtotal de una selección desde el que su envío es gratis. */
  umbralCentavos: number;
  /** Parte del costo real de las guías que Viviendo Vino le paga al aliado por un envío gratis (5000 = 50 %). */
  apoyoBps: number;
  /** Tope de botellas por compra. */
  maxBotellas: number;
};

export const CONFIG_ENVIO_INICIAL: ConfigEnvio = { umbralCentavos: 200_000, apoyoBps: 5_000, maxBotellas: 24 };

/**
 * Un escalón de la tabla: de la fila anterior + 1 hasta `hastaBotellas`, el cliente paga `cobroCentavos`.
 * `costoCentavos`: lo que cuestan de verdad las guías de ese escalón (con IVA); de ahí sale el apoyo de un envío gratis.
 */
export type Tarifa = { hastaBotellas: number; cobroCentavos: number; costoCentavos: number };

/** Precio nacional de una guía de Tres Guerras con IVA (cotizador web, 14 dic 2026; el más alto de 5 ciudades). */
export const GUIA_CHICA_CENTAVOS = 17_284; // caja de 1 o 2 botellas (cobra hasta 5 kg)
export const GUIA_GRANDE_CENTAVOS = 37_468; // caja de 3 a 6 botellas (cobra hasta 15 kg)

/** Cajas más baratas para n botellas: cajas de 6 y, si sobran 1 o 2, una chica (3 a 5 sobrantes van en otra de 6). */
export function cajasPara(botellas: number): { grandes: number; chicas: number } {
  const resto = botellas % 6;
  return { grandes: Math.floor(botellas / 6) + (resto >= 3 ? 1 : 0), chicas: resto > 0 && resto < 3 ? 1 : 0 };
}

/**
 * Tabla estándar (Matriz de envíos, 15 dic 2026): una guía por caja, con el precio nacional de cada caja; el cobro es
 * el costo redondeado hacia arriba a $5. Un escalón por cada cambio de cajas (2, 6, 8, 12, 14, 18, 20, 24 botellas).
 */
export const TARIFA_ESTANDAR: Tarifa[] = [2, 6, 8, 12, 14, 18, 20, 24].map((hasta) => {
  const c = cajasPara(hasta);
  const costo = c.grandes * GUIA_GRANDE_CENTAVOS + c.chicas * GUIA_CHICA_CENTAVOS;
  return { hastaBotellas: hasta, costoCentavos: costo, cobroCentavos: Math.ceil(costo / 500) * 500 };
});

/** Escalones ordenados y sin repetidos (si se repite un tope, gana el último). */
export function ordenarTarifa(tabla: readonly Tarifa[]): Tarifa[] {
  const porTope = new Map<number, Tarifa>();
  for (const t of tabla) porTope.set(t.hastaBotellas, t);
  return [...porTope.values()].sort((a, b) => a.hastaBotellas - b.hastaBotellas);
}

/** Escalón que cubre `botellas`; null si la tabla no llega a ese número. */
export function escalon(botellas: number, tabla: readonly Tarifa[]): Tarifa | null {
  if (!Number.isInteger(botellas) || botellas < 1) return null;
  return ordenarTarifa(tabla).find((t) => botellas <= t.hastaBotellas) ?? null;
}

/** Lo que paga el cliente por enviar `botellas` con esta tabla; null si la tabla no llega a ese número. */
export function cobroPorBotellas(botellas: number, tabla: readonly Tarifa[]): number | null {
  return escalon(botellas, tabla)?.cobroCentavos ?? null;
}

/** Apoyo de Viviendo Vino por un envío gratis: el porcentaje del costo real, al centavo. */
export const apoyoDe = (costoCentavos: number, config: Pick<ConfigEnvio, "apoyoBps">) => Math.round((costoCentavos * config.apoyoBps) / 10_000);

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
  const fila = escalon(sel.botellas, tabla);
  if (!fila) return { ok: false, error: "sin-tarifa" };
  if (sel.subtotalCentavos >= config.umbralCentavos) {
    const apoyo = apoyoDe(fila.costoCentavos, config);
    return { ok: true, gratis: true, clienteCentavos: 0, aliadoCentavos: apoyo, apoyoCentavos: apoyo, faltaCentavos: 0 };
  }
  return { ok: true, gratis: false, clienteCentavos: fila.cobroCentavos, aliadoCentavos: fila.cobroCentavos, apoyoCentavos: 0, faltaCentavos: config.umbralCentavos - sel.subtotalCentavos };
}

/**
 * Lo que muestra la barra de envío gratis de una selección: cuánto lleva en vinos, cuánto le falta (al centavo) y el
 * avance de 0 a 1. Es la misma regla que `envioSeleccion`: gratis cuando el subtotal de esa selección llega al umbral.
 */
export function progresoEnvioGratis(subtotalCentavos: number, umbralCentavos: number): { gratis: boolean; faltaCentavos: number; avance: number } {
  const sub = Math.max(0, Math.trunc(subtotalCentavos));
  const umbral = Math.max(0, Math.trunc(umbralCentavos));
  const falta = Math.max(0, umbral - sub);
  return { gratis: falta === 0, faltaCentavos: falta, avance: umbral === 0 ? 1 : Math.min(1, sub / umbral) };
}

/** Avance hacia el envío gratis, de 0 a 1 (para la barra del carrito). */
export function avanceEnvioGratis(subtotalCentavos: number, config: ConfigEnvio): number {
  if (config.umbralCentavos <= 0) return 1;
  return Math.max(0, Math.min(1, subtotalCentavos / config.umbralCentavos));
}

/** Nota de envío de un grupo de botellas de una selección (kits prearmados): "Envío gratis" o su costo. */
export function notaEnvio(sel: { subtotalCentavos: number; botellas: number }, umbralCentavos: number, tabla: readonly Tarifa[]): { gratis: boolean; cobroCentavos: number | null } {
  if (sel.subtotalCentavos >= umbralCentavos) return { gratis: true, cobroCentavos: 0 };
  return { gratis: false, cobroCentavos: escalon(sel.botellas, tabla.length ? tabla : TARIFA_ESTANDAR)?.cobroCentavos ?? null };
}

// ---------- Panel: validar una tabla capturada ----------

export type TarifaInput = { hasta: string; cobro: string; costo: string };

/**
 * Tabla del formulario del panel → escalones. Reglas: topes enteros de 1 al máximo de botellas, sin repetir; cobro y
 * costo real en pesos (0 a 9,999.99); el último escalón cubre el máximo; un escalón con más botellas no cobra menos
 * que uno con menos.
 */
export function validarTarifa(filas: readonly TarifaInput[], maxBotellas: number): { ok: true; tabla: Tarifa[] } | { ok: false; error: string } {
  const tabla: Tarifa[] = [];
  const pesos = (t: string) => {
    const s = t.replace(/[$\s,]/g, "");
    return /^\d{1,4}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null;
  };
  for (const f of filas) {
    if (!f.hasta.trim() && !f.cobro.trim() && !f.costo.trim()) continue;
    const hasta = /^\d{1,2}$/.test(f.hasta.trim()) ? Number(f.hasta.trim()) : NaN;
    if (!(hasta >= 1 && hasta <= maxBotellas)) return { ok: false, error: `Cada escalón va de 1 a ${maxBotellas} botellas.` };
    const cobro = pesos(f.cobro);
    if (cobro === null) return { ok: false, error: "Escribe cada cobro en pesos (por ejemplo, 175)." };
    const costo = pesos(f.costo);
    if (costo === null) return { ok: false, error: "Escribe el costo real de las guías en pesos (por ejemplo, 172.84)." };
    if (tabla.some((t) => t.hastaBotellas === hasta)) return { ok: false, error: `El escalón de ${hasta} botellas está repetido.` };
    tabla.push({ hastaBotellas: hasta, cobroCentavos: cobro, costoCentavos: costo });
  }
  if (!tabla.length) return { ok: false, error: "Agrega al menos un escalón." };
  const orden = ordenarTarifa(tabla);
  if (orden[orden.length - 1].hastaBotellas < maxBotellas) return { ok: false, error: `El último escalón tiene que llegar a ${maxBotellas} botellas.` };
  for (let i = 1; i < orden.length; i++) {
    if (orden[i].cobroCentavos < orden[i - 1].cobroCentavos) return { ok: false, error: "Un escalón con más botellas no puede cobrar menos que uno con menos." };
  }
  return { ok: true, tabla: orden };
}

// ---------- Panel: validar la configuración general ----------

export type ConfigEnvioInput = { umbral: string; apoyo: string; max: string };

/** Umbral de envío gratis en pesos (0 apaga el envío gratis), apoyo en % del costo real y tope de botellas. */
export function validarConfigEnvio(i: ConfigEnvioInput): { ok: true; config: ConfigEnvio } | { ok: false; errors: Record<string, string> } {
  const e: Record<string, string> = {};
  const umbralTxt = i.umbral.replace(/[$\s,]/g, "");
  const umbral = /^\d{1,6}(\.\d{1,2})?$/.test(umbralTxt) ? Math.round(Number(umbralTxt) * 100) : NaN;
  if (!(umbral >= 0 && umbral <= 10_000_000)) e.umbral = "Escribe el monto en pesos, por ejemplo 2000.";
  const apoyoTxt = i.apoyo.replace(/[%\s]/g, "");
  const apoyo = /^\d{1,3}(\.\d{1,2})?$/.test(apoyoTxt) ? Math.round(Number(apoyoTxt) * 100) : NaN;
  if (!(apoyo >= 0 && apoyo <= 10_000)) e.apoyo = "Escribe un porcentaje de 0 a 100, por ejemplo 50.";
  const max = /^\d{1,2}$/.test(i.max.trim()) ? Number(i.max.trim()) : NaN;
  if (!(max >= 1 && max <= 48)) e.max = "Escribe un número de 1 a 48.";
  if (Object.keys(e).length) return { ok: false, errors: e };
  return { ok: true, config: { umbralCentavos: umbral, apoyoBps: apoyo, maxBotellas: max } };
}
