import { z } from "zod";
import { ipDe, leerJson } from "@/lib/checkout/request";
import { isRateLimited } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Métricas de carrito: el navegador avisa cuándo se creó su carrito, cuándo lo vio y cuándo llegó al checkout. Solo un
// identificador al azar y el número de kits: nada de datos personales. Cada momento cuenta una vez por carrito (la base
// ignora los repetidos). Nunca falla hacia el cliente: si no se puede guardar, la tienda sigue igual.

const bodySchema = z.object({
  id: z.string().uuid(),
  tipo: z.enum(["creado", "carrito", "checkout"]),
  kits: z.number().int().min(0).max(10),
});

export async function POST(request: Request) {
  if (isRateLimited(`carrito-evento:${ipDe(request)}`, Date.now(), { max: 60, windowMs: 10 * 60_000 })) return new Response(null, { status: 204 });
  const leido = await leerJson(request, 1_000);
  const parsed = leido.ok ? bodySchema.safeParse(leido.body) : null;
  if (!parsed?.success) return new Response(null, { status: 204 });
  const { error } = await supabaseAdmin()
    .from("carrito_eventos")
    .upsert({ carrito_id: parsed.data.id, tipo: parsed.data.tipo, kits: parsed.data.kits }, { onConflict: "carrito_id,tipo", ignoreDuplicates: true });
  if (error) console.error("carrito: no se guardó el evento", error.code);
  return new Response(null, { status: 204 });
}
