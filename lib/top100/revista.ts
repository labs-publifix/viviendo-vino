import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { elegirPdf } from "./suscripcion";

// La revista en PDF vive en un bucket PRIVADO de Supabase Storage (SQL: 20261225000000_revista_top100.sql). Solo se
// entrega con enlaces firmados que vencen.

const BUCKET = "revistas";
export const ARCHIVO_REVISTA = "Viviendo-Vino-Top-100-de-Rafa-2026.pdf";
/** En pantalla, una hora; en el correo, 7 días. */
export const VENCE_PANTALLA_S = 3600;
export const VENCE_CORREO_S = 7 * 24 * 3600;

/**
 * Enlaces firmados al PDF, uno por cada duración. Se usa el PDF más reciente del bucket, se llame como se llame (al
 * subirlo a mano el nombre puede cambiar); quien lo descarga siempre lo recibe como ARCHIVO_REVISTA.
 */
export async function enlacesRevista(...segundos: number[]): Promise<string[] | null> {
  const bucket = supabaseAdmin().storage.from(BUCKET);
  const lista = await bucket.list("", { limit: 100, sortBy: { column: "created_at", order: "desc" } });
  if (lista.error) {
    console.error("revista: no se pudo leer el bucket", BUCKET, lista.error.message);
    return null;
  }
  const archivo = elegirPdf(lista.data.map((o) => o.name), ARCHIVO_REVISTA);
  if (!archivo) {
    console.error("revista: el bucket no tiene ningún PDF", BUCKET, `${lista.data.length} archivos`);
    return null;
  }
  const firmas = await Promise.all(segundos.map((s) => bucket.createSignedUrl(archivo, s, { download: ARCHIVO_REVISTA })));
  const fallo = firmas.find((f) => f.error || !f.data?.signedUrl);
  if (fallo) {
    console.error("revista: no se pudo firmar el enlace", fallo.error?.message ?? "sin enlace");
    return null;
  }
  return firmas.map((f) => f.data!.signedUrl);
}
