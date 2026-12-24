import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Token de baja: "<id del registro>.<firma HMAC>". No contiene el correo.

function secret(): string {
  const value = process.env.WAITLIST_TOKEN_SECRET;
  if (!value || value.length < 32) throw new Error("WAITLIST_TOKEN_SECRET falta o es muy corto (mínimo 32 caracteres).");
  return value;
}

function sign(id: string): string {
  return createHmac("sha256", secret()).update(`unsubscribe:${id}`).digest("base64url");
}

export function unsubscribeToken(id: string): string {
  return `${id}.${sign(id)}`;
}

/** Devuelve el id del registro si la firma es válida. */
export function verifyUnsubscribeToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const [id, signature, extra] = token.split(".");
  if (!id || !signature || extra !== undefined) return null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return id;
}

// Token para bajar la revista desde un correo: "<id>.<vence, en segundos>.<firma>". La firma es de otro tipo que la de
// baja, así que uno no sirve en lugar del otro.
const REVISTA_DIAS = 30;

const signRevista = (id: string, vence: number) => createHmac("sha256", secret()).update(`revista:${id}:${vence}`).digest("base64url");

export function revistaToken(id: string, ahora = Date.now()): string {
  const vence = Math.floor(ahora / 1000) + REVISTA_DIAS * 86400;
  return `${id}.${vence}.${signRevista(id, vence)}`;
}

/** Devuelve el id del registro si la firma es válida y no ha vencido. */
export function verifyRevistaToken(token: string | null | undefined, ahora = Date.now()): string | null {
  const m = /^([0-9a-f-]{36})\.(\d{10})\.([\w-]{43})$/i.exec(token ?? "");
  if (!m || Number(m[2]) * 1000 < ahora) return null;
  const expected = Buffer.from(signRevista(m[1], Number(m[2])));
  const given = Buffer.from(m[3]);
  return expected.length === given.length && timingSafeEqual(expected, given) ? m[1] : null;
}
