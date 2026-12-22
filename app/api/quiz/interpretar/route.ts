import { emptyUsage, interpretar } from "@/lib/quiz/ai";
import { hashIp, overInterpretCap, quizEnabled } from "@/lib/quiz/guard";
import { interpretarSinIa } from "@/lib/quiz/heuristica";
import { aceptar, interpretarSchema } from "@/lib/quiz/plan-schema";

// POST /api/quiz/interpretar: "viene mi suegra y hay mole" → las respuestas que ya se pueden contestar; el quiz pregunta
// solo lo que falte. Si la IA no contesta a tiempo, se usan palabras clave. No guarda nada.

export const maxDuration = 15;
const TIEMPO_IA_MS = 5000;

export async function POST(request: Request) {
  const parsed = interpretarSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Cuéntanos un poco más de tu plan." }, { status: 400 });
  const { comentario } = parsed.data;
  if (quizEnabled() && !overInterpretCap(hashIp(request))) {
    const r = await interpretar(comentario, Date.now() + TIEMPO_IA_MS, emptyUsage());
    if (r.ok) return Response.json({ ok: true, ...aceptar(r.data) });
  }
  return Response.json({ ok: true, ...interpretarSinIa(comentario) });
}
