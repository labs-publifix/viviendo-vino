// Entrega estimada: de 3 a 7 días hábiles desde la compra (Información de Envíos §3). Días hábiles: de lunes a viernes,
// sin los festivos oficiales (Ley Federal del Trabajo, art. 74). El día de la compra no cuenta. Hora de México.

export const ENTREGA_MIN = 3;
export const ENTREGA_MAX = 7;

type Dia = { y: number; m: number; d: number };
const utc = (x: Dia) => new Date(Date.UTC(x.y, x.m - 1, x.d));

/** n-ésimo lunes del mes. */
function lunes(y: number, m: number, n: number): number {
  const primero = utc({ y, m, d: 1 }).getUTCDay();
  return 1 + ((8 - primero) % 7) + (n - 1) * 7;
}

export function esFestivo({ y, m, d }: Dia): boolean {
  if ((m === 1 && d === 1) || (m === 5 && d === 1) || (m === 9 && d === 16) || (m === 12 && d === 25)) return true;
  if (m === 2) return d === lunes(y, 2, 1);
  if (m === 3) return d === lunes(y, 3, 3);
  if (m === 11) return d === lunes(y, 11, 3);
  return m === 10 && d === 1 && (y - 2024) % 6 === 0; // cambio de gobierno federal
}

function hoyMx(ahora: Date): Dia {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora).split("-").map(Number);
  return { y, m, d };
}

export function sumarHabiles(desde: Dia, n: number): Dia {
  const f = utc(desde);
  let quedan = n;
  let x = desde;
  while (quedan > 0) {
    f.setUTCDate(f.getUTCDate() + 1);
    x = { y: f.getUTCFullYear(), m: f.getUTCMonth() + 1, d: f.getUTCDate() };
    const dia = f.getUTCDay();
    if (dia !== 0 && dia !== 6 && !esFestivo(x)) quedan--;
  }
  return x;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "entre el 28 de diciembre y el 4 de enero", o "entre el 8 y el 14 de enero" si es el mismo mes. */
export function textoEntrega(ahora: Date): string {
  const hoy = hoyMx(ahora);
  const a = sumarHabiles(hoy, ENTREGA_MIN);
  const b = sumarHabiles(hoy, ENTREGA_MAX);
  return `entre el ${a.d}${a.m === b.m ? "" : ` de ${MESES[a.m - 1]}`} y el ${b.d} de ${MESES[b.m - 1]}`;
}
