import { z } from "zod";
import { ipDe, leerJson } from "@/lib/checkout/request";
import { isRateLimited } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Métricas de la voz de Rafa: el navegador avisa cuándo empieza una escucha, hasta dónde llega y si después agregó ese
// vino al carrito. Solo identificadores al azar y el vino: nada de datos personales. Cada momento cuenta una vez por
// escucha (la base ignora los repetidos). Nunca falla hacia el cliente: si no se puede guardar, el audio sigue igual.

const bodySchema = z.object({
  escucha: z.string().uuid(),
  oyente: z.string().uuid(),
  vino: z.string().regex(/^[a-z0-9-]{1,120}$/),
  tipo: z.enum(["inicio", "p25", "p50", "p75", "completo", "carrito"]),
  origen: z.enum(["tarjeta", "foto", "ficha", "reproductor", "sistema", "blog", "quiz"]).optional(),
});

export async function POST(request: Request) {
  if (isRateLimited(`voz-evento:${ipDe(request)}`, Date.now(), { max: 240, windowMs: 10 * 60_000 })) return new Response(null, { status: 204 });
  const leido = await leerJson(request, 1_000);
  const parsed = leido.ok ? bodySchema.safeParse(leido.body) : null;
  if (!parsed?.success) return new Response(null, { status: 204 });
  const d = parsed.data;
  const { error } = await supabaseAdmin()
    .from("voz_eventos")
    .upsert(
      { escucha_id: d.escucha, oyente_id: d.oyente, producto_slug: d.vino, tipo: d.tipo, origen: d.tipo === "inicio" ? (d.origen ?? null) : null },
      { onConflict: "escucha_id,tipo", ignoreDuplicates: true },
    );
  if (error) console.error("voz: no se guardó el evento", error.code);
  return new Response(null, { status: 204 });
}
