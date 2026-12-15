import { z } from "zod";
import { ipDe, leerJson } from "@/lib/checkout/request";
import { isRateLimited } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Métricas de carrito: el navegador avisa cuándo se creó su carrito, cuándo lo vio y cuándo llegó al checkout. Solo un
// identificador al azar y el número de botellas: nada de datos personales. Cada momento cuenta una vez por carrito (la base
// ignora los repetidos). Nunca falla hacia el cliente: si no se puede guardar, la tienda sigue igual.

const bodySchema = z.object({
  id: z.string().uuid(),
  tipo: z.enum(["creado", "carrito", "checkout"]),
  botellas: z.number().int().min(0).max(48),
});

export async function POST(request: Request) {
  if (isRateLimited(`carrito-evento:${ipDe(request)}`, Date.now(), { max: 60, windowMs: 10 * 60_000 })) return new Response(null, { status: 204 });
  const leido = await leerJson(request, 1_000);
  const parsed = leido.ok ? bodySchema.safeParse(leido.body) : null;
  if (!parsed?.success) return new Response(null, { status: 204 });
  const fila = { carrito_id: parsed.data.id, tipo: parsed.data.tipo };
  const db = supabaseAdmin().from("carrito_eventos");
  let { error } = await db.upsert({ ...fila, botellas: parsed.data.botellas }, { onConflict: "carrito_id,tipo", ignoreDuplicates: true });
  // Base sin la columna de botellas (falta su SQL): se guarda el momento sin el número.
  if (error?.code === "42703" || error?.code === "PGRST204") ({ error } = await db.upsert(fila, { onConflict: "carrito_id,tipo", ignoreDuplicates: true }));
  if (error) console.error("carrito: no se guardó el evento", error.code);
  return new Response(null, { status: 204 });
}
