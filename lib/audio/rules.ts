// La voz de Rafa: reglas puras del audio de cada vino (validación del panel, tiempos y forma de onda).

export const BARRAS = 56;
export const AUDIO_MAX_BYTES = 3 * 1024 * 1024;
export const AUDIO_MAX_SEGUNDOS = 300;
export const TEXTO_MAX = 3000;

export type AudioVino = {
  url: string;
  segundos: number;
  /** Altura de cada barra de la forma de onda, de 0 a 100. */
  picos: number[];
  /** Lo que dice Rafa (transcripción). null si aún no se captura. */
  texto: string | null;
};

/** 45.4 → "0:45"; 75 → "1:15". */
export function tiempo(segundos: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(segundos) ? segundos : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "0:12 de 0:45", para lectores de pantalla. */
export function tiempoLeido(actual: number, total: number): string {
  const p = (s: number) => {
    const t = Math.max(0, Math.floor(s));
    const m = Math.floor(t / 60);
    const r = t % 60;
    return m ? `${m} min ${r} s` : `${r} s`;
  };
  return `${p(actual)} de ${p(total)}`;
}

/** Tipo real del audio por sus primeros bytes (no por lo que diga el navegador). */
export function tipoAudio(buf: Uint8Array): { ext: string; type: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return { ext: "mp3", type: "audio/mpeg" }; // "ID3"
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return { ext: "mp3", type: "audio/mpeg" }; // trama MPEG
  if (String.fromCharCode(...buf.slice(4, 8)) === "ftyp") return { ext: "m4a", type: "audio/mp4" };
  return null;
}

/** Reduce cualquier lista de amplitudes (0..1 o 0..100) a `n` barras de 8 a 100, con el pico al 95 %. */
export function picosDe(valores: ArrayLike<number>, n = BARRAS): number[] {
  const len = valores.length;
  if (!len) return [];
  const rms: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * len) / n);
    const b = Math.max(a + 1, Math.floor(((i + 1) * len) / n));
    let sum = 0;
    for (let j = a; j < b; j++) sum += valores[j] * valores[j];
    rms.push(Math.sqrt(sum / (b - a)));
  }
  const tope = [...rms].sort((x, y) => x - y)[Math.min(n - 1, Math.floor(n * 0.95))] || 1;
  return rms.map((r) => Math.max(8, Math.min(100, Math.round(100 * (r / tope) ** 0.8))));
}

/** Valida lo que manda el formulario del panel. */
export function validarAudio(input: { segundos: string; picos: string; texto: string }):
  | { ok: true; segundos: number; picos: number[]; texto: string | null }
  | { ok: false; error: string } {
  const segundos = Math.round(Number(input.segundos) * 10) / 10;
  if (!Number.isFinite(segundos) || segundos < 3 || segundos > AUDIO_MAX_SEGUNDOS) return { ok: false, error: "No pudimos leer la duración del audio. Prueba con otro archivo MP3." };
  let picos: unknown;
  try {
    picos = JSON.parse(input.picos);
  } catch {
    picos = null;
  }
  if (!Array.isArray(picos) || picos.length < 8 || picos.length > 128 || !picos.every((p) => Number.isInteger(p) && p >= 0 && p <= 100)) {
    return { ok: false, error: "No pudimos leer la forma del audio. Prueba con otro archivo MP3." };
  }
  const texto = input.texto.replace(/\r\n/g, "\n").trim();
  if (texto.length > TEXTO_MAX) return { ok: false, error: `La transcripción es muy larga (máximo ${TEXTO_MAX} caracteres).` };
  return { ok: true, segundos, picos: picos as number[], texto: texto || null };
}

/** Convierte la fila de la base en el audio de la tienda; null si el vino no tiene audio o la fila está incompleta. */
export function audioDeFila(f: { audio_url?: string | null; audio_segundos?: number | string | null; audio_picos?: number[] | null; audio_texto?: string | null }): AudioVino | null {
  const url = f.audio_url?.trim();
  const segundos = Number(f.audio_segundos);
  if (!url || !(url.startsWith("/") || url.startsWith("https://")) || !Number.isFinite(segundos) || segundos <= 0) return null;
  const picos = Array.isArray(f.audio_picos) && f.audio_picos.length >= 8 ? f.audio_picos.map((p) => Math.max(0, Math.min(100, Number(p) || 0))) : Array(BARRAS).fill(40);
  return { url, segundos, picos, texto: f.audio_texto?.trim() || null };
}
