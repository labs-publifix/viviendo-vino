"use server";

import { refresh, updateTag } from "next/cache";
import { audit } from "@/lib/admin/audit";
import { refrescarTienda } from "@/lib/admin/refrescar-tienda";
import { requireAdmin } from "@/lib/admin/session";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Panel › Contenido › Quiz IA: si la portada abre con el quiz o con el hero de Rafa (solo admin).

/** Valor vigente, sin caché: lo que se acaba de guardar. */
export async function leerQuizEnPortada(): Promise<boolean> {
  await requireAdmin(["admin"]);
  const { data } = await supabaseAdmin().from("configuracion_tienda").select("quiz_en_portada").eq("id", true).maybeSingle();
  return data?.quiz_en_portada !== false;
}

export async function guardarQuizEnPortada(encendido: boolean): Promise<{ ok: boolean; mensaje: string }> {
  const user = await requireAdmin(["admin"]);
  const nuevo = { quiz_en_portada: encendido === true };
  const db = supabaseAdmin();
  const { data: antes } = await db.from("configuracion_tienda").select("quiz_en_portada").eq("id", true).maybeSingle();
  const { error } = await db.from("configuracion_tienda").upsert({ id: true, ...nuevo, updated_at: new Date().toISOString(), updated_by: user.id });
  if (error) {
    console.error("admin/quiz: no se guardó el interruptor", error.code);
    return { ok: false, mensaje: "No se pudo guardar. Intenta otra vez." };
  }
  await audit(user, "editar", "configuracion_tienda", null, antes ?? null, nuevo);
  updateTag("tienda");
  refrescarTienda(["/inicio"]);
  refresh();
  return { ok: true, mensaje: nuevo.quiz_en_portada ? "Listo: la portada abre con el Quiz IA." : "Listo: la portada abre con la foto de Rafa." };
}
