import { ORIGEN_TOP100, RUTA_TOP100 } from "@/lib/top100/meta";
import { enlacesRevista, VENCE_PANTALLA_S } from "@/lib/top100/revista";
import { verifyRevistaToken } from "@/lib/tokens";

// Botón "Descargar la revista" de los correos a la lista: quien ya dejó su correo la baja sin formulario. El enlace
// lleva un token personal que vence; aquí se crea en ese momento el enlace firmado al PDF (el bucket es privado).
export async function GET(request: Request) {
  const id = verifyRevistaToken(new URL(request.url).searchParams.get("t"));
  const enlaces = id ? await enlacesRevista(VENCE_PANTALLA_S) : null;
  if (enlaces) console.log("revista: descarga desde un correo", ORIGEN_TOP100);
  // Enlace vencido o alterado, o PDF no disponible: al artículo, donde se puede pedir de nuevo.
  const destino = enlaces?.[0] ?? RUTA_TOP100;
  return new Response(null, { status: 302, headers: { Location: destino, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
