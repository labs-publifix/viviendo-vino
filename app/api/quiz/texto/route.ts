import { emptyUsage, quizModel, redactar } from "@/lib/quiz/ai";
import { getQuizCatalog } from "@/lib/quiz/catalog";
import { hashIp, overTextCap, quizEnabled } from "@/lib/quiz/guard";
import { textoSchema } from "@/lib/quiz/plan-schema";
import { hashTexto } from "@/lib/quiz/plan-server";
import { getSesionPlan, guardarTexto, saveTexto } from "@/lib/quiz/store";
import { after } from "next/server";

// POST /api/quiz/texto: el porqué de los vinos de un resultado ya guardado. Recibe solo su id: lo que se le pasa a la IA
// sale de la base, nunca del navegador. Cada resultado se redacta una vez. Si la IA falla, el texto prearmado se queda.

export const maxDuration = 30;
const TIEMPO_IA_MS = 9000;
const sinTexto = () => Response.json({ ok: true, motivos: null });

export async function POST(request: Request) {
  if (!quizEnabled() || overTextCap(hashIp(request))) return sinTexto();
  const parsed = textoSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
  const s = await getSesionPlan(parsed.data.quiz_id);
  if (!s) return Response.json({ ok: false }, { status: 404 });
  if (s.texto) return Response.json({ ok: true, motivos: s.texto.vinos });

  const store = await getQuizCatalog().catch(() => null);
  if (!store) return sinTexto();
  const usage = emptyUsage();
  const r = await redactar(
    {
      respuestas: s.respuestas,
      extra: s.extra,
      comentario: s.comentario,
      vinos: s.recomendacion.vinos.map((v) => ({ slug: v.slug, nombre: store.info.get(v.slug)?.name ?? v.slug, rol: v.rol, ficha: store.info.get(v.slug)?.ficha ?? null })),
    },
    Date.now() + TIEMPO_IA_MS,
    usage,
  );
  const consumo = { modelo: usage.input > 0 ? quizModel() : null, tokens_entrada: usage.input, tokens_salida: usage.output, tokens_cache: usage.cacheRead, tokens_cache_escritura: usage.cacheWrite };
  after(async () => {
    await guardarTexto(s.id, r.ok ? { narrativa: r.data, ...consumo } : { texto_prearmado: true, ...consumo });
    if (r.ok && !s.comentario) await saveTexto(hashTexto(s.respuestas, s.extra, s.recomendacion), s.recomendacion.perfil, r.data, quizModel());
  });
  if (!r.ok) {
    console.info("quiz: se queda el texto prearmado", r.reason);
    return sinTexto();
  }
  return Response.json({ ok: true, motivos: r.data.vinos });
}
