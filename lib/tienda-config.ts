import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Interruptores de la tienda (tabla configuracion_tienda). Hoy: si la portada abre con el Quiz IA o con el hero de Rafa.
// Si la tabla todavía no existe, manda el valor inicial (quiz encendido).

export async function quizEnPortada(): Promise<boolean> {
  "use cache";
  cacheLife("minutes");
  cacheTag("tienda");
  // Con el quiz en pausa (QUIZ_ENABLED=false) la portada no puede abrir con él.
  if (process.env.QUIZ_ENABLED?.trim().toLowerCase() === "false") return false;
  try {
    const { data } = await supabaseAdmin().from("configuracion_tienda").select("quiz_en_portada").eq("id", true).maybeSingle();
    return data?.quiz_en_portada !== false;
  } catch {
    return true;
  }
}
