import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { getQuizCatalog } from "@/lib/quiz/catalog";
import { PERFILES } from "@/lib/quiz/config";
import { PAUSED_MESSAGE, TOO_MANY_MESSAGE, hashIp, overHourlyCap, quizEnabled } from "@/lib/quiz/guard";
import { recomendar } from "@/lib/quiz/plan";
import { planSchema } from "@/lib/quiz/plan-schema";
import { hashTexto, resultadoDe } from "@/lib/quiz/plan-server";
import { getTexto, insertSession, touchTexto } from "@/lib/quiz/store";

// POST /api/quiz/plan: respuestas → el vino principal, sus alternativas y cuántas llevar, con precio, existencias y envío
// de hoy. Responde sin esperar a la IA: si el porqué de estos vinos ya está escrito, viene incluido; si no, el
// navegador lo pide después en /api/quiz/texto y mientras muestra el prearmado.

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function POST(request: Request) {
  if (!quizEnabled()) return fail(503, PAUSED_MESSAGE);
  if (overHourlyCap(hashIp(request))) return fail(429, TOO_MANY_MESSAGE);
  const parsed = planSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "No pudimos leer tus respuestas. Recarga la página e intenta de nuevo.");
  const { respuestas, extra, comentario, session_id, origen, repeticion } = parsed.data;

  const inicio = Date.now();
  const store = await getQuizCatalog().catch((err) => {
    console.error("quiz: no se pudo leer el catálogo", err instanceof Error ? err.message : err);
    return null;
  });
  const recomendacion = store && recomendar(respuestas, extra, store.catalog.wines, PERFILES);
  if (!recomendacion) return fail(503, "No pudimos elegir tu vino en este momento. Intenta de nuevo en un minuto.");

  // Con un plan escrito a mano el texto se redacta para esa persona; sin él, se reutiliza.
  const hash = hashTexto(respuestas, extra, recomendacion);
  const texto = comentario ? null : await getTexto(hash);
  if (texto) after(() => touchTexto(hash));

  const id = randomUUID();
  const [guardado, resultado] = await Promise.all([
    insertSession({
      id,
      version: 2,
      session_id: session_id ?? null,
      respuestas,
      comentario: comentario ?? null,
      restricciones: extra,
      perfil: recomendacion.perfil,
      recomendacion,
      narrativa: texto,
      narrativa_en_cache: texto !== null,
      ocasion: respuestas.plan,
      presupuesto: respuestas.precio,
      origen: origen ?? null,
      repeticion,
      latencia_ms: Date.now() - inicio,
    }),
    resultadoDe({ id, respuestas, extra, recomendacion, texto }).catch(() => null),
  ]);
  if (!resultado) return fail(503, "No pudimos elegir tu vino en este momento. Intenta de nuevo en un minuto.");
  // Sin sesión guardada no hay texto a la medida, enlace para compartir ni correo.
  return Response.json({ ok: true, resultado: guardado ? resultado : { ...resultado, faltaTexto: false }, compartible: guardado });
}
