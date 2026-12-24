import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";

// La revista en PDF vive en un bucket PRIVADO de Supabase Storage (SQL: 20261225000000_revista_top100.sql). Solo se
// entrega con enlaces firmados que vencen.

const BUCKET = "revistas";
export const ARCHIVO_REVISTA = "Viviendo-Vino-Top-100-de-Rafa-2026.pdf";
/** En pantalla, una hora; en el correo, 7 días. */
export const VENCE_PANTALLA_S = 3600;
export const VENCE_CORREO_S = 7 * 24 * 3600;

export async function enlaceRevista(segundos: number): Promise<string | null> {
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(ARCHIVO_REVISTA, segundos, { download: ARCHIVO_REVISTA });
  if (error || !data?.signedUrl) {
    console.error("revista: no se pudo firmar el enlace", error?.name ?? "sin enlace");
    return null;
  }
  return data.signedUrl;
}
