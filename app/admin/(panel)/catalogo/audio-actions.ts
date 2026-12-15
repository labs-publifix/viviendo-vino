"use server";

import { refresh, updateTag } from "next/cache";
import { audit } from "@/lib/admin/audit";
import { PAGINAS_CATALOGO, refrescarTienda } from "@/lib/admin/refrescar-tienda";
import { requireAdmin } from "@/lib/admin/session";
import { AUDIO_MAX_BYTES, TEXTO_MAX, tipoAudio, validarAudio } from "@/lib/audio/rules";
import { supabaseAdmin } from "@/lib/supabase-admin";

// La voz de Rafa en el panel: subir, cambiar o quitar el audio de un vino y su transcripción. Solo administradores.
// La duración y la forma de onda las calcula el navegador al elegir el archivo; aquí se validan y el tipo del archivo
// se comprueba por sus primeros bytes.

export type AudioState = { ok?: boolean; message?: string; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLS = "id, slug, audio_url, audio_segundos, audio_picos, audio_texto";

function done(slug: string) {
  updateTag("catalogo");
  refrescarTienda([...PAGINAS_CATALOGO, `/vinos/${slug}`]);
  refresh();
}

export async function guardarAudio(_prev: AudioState, form: FormData): Promise<AudioState> {
  const user = await requireAdmin(["admin"]);
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: "No se pudo guardar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: antes, error: e0 } = await db.from("productos").select(COLS).eq("id", id).maybeSingle();
  if (e0?.code === "42703") return { error: "Falta correr el SQL de la voz de Rafa en esta base." };
  if (!antes) return { error: "Ese vino ya no existe. Recarga la página." };

  const archivo = form.get("audio");
  const texto = String(form.get("texto") ?? "");
  let cambios: Record<string, unknown>;

  if (archivo instanceof File && archivo.size > 0) {
    if (archivo.size > AUDIO_MAX_BYTES) return { error: "El audio pesa demasiado. Usa un MP3 de menos de 3 MB." };
    const buf = new Uint8Array(await archivo.arrayBuffer());
    const tipo = tipoAudio(buf);
    if (!tipo) return { error: "El archivo tiene que ser MP3 o M4A." };
    const v = validarAudio({ segundos: String(form.get("segundos") ?? ""), picos: String(form.get("picos") ?? ""), texto });
    if (!v.ok) return { error: v.error };
    const path = `${antes.slug}-${Date.now()}.${tipo.ext}`;
    const storage = db.storage.from("audios");
    const { error } = await storage.upload(path, buf, { contentType: tipo.type, upsert: false, cacheControl: "31536000" });
    if (error) {
      console.error("admin/audio: no se subió el audio", error.message);
      return { error: "No se pudo subir el audio. Intenta otra vez." };
    }
    cambios = { audio_url: storage.getPublicUrl(path).data.publicUrl, audio_segundos: v.segundos, audio_picos: v.picos, audio_texto: v.texto };
  } else {
    if (!antes.audio_url) return { error: "Elige primero el archivo de audio." };
    const limpio = texto.replace(/\r\n/g, "\n").trim();
    if (limpio.length > TEXTO_MAX) return { error: `La transcripción es muy larga (máximo ${TEXTO_MAX} caracteres).` };
    cambios = { audio_texto: limpio || null };
  }

  const { error } = await db.from("productos").update(cambios).eq("id", id);
  if (error) {
    console.error("admin/audio: no se guardó", error.message);
    return { error: "No se pudo guardar. Intenta otra vez." };
  }
  await audit(user, "editar", "productos", id, antes, { ...antes, ...cambios });
  done(antes.slug as string);
  return { ok: true, message: "audio_url" in cambios ? "Audio guardado. Ya suena en la tienda." : "Transcripción guardada." };
}

export async function quitarAudio(id: string): Promise<AudioState> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(id)) return { error: "No se pudo quitar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: antes } = await db.from("productos").select(COLS).eq("id", id).maybeSingle();
  if (!antes) return { error: "Ese vino ya no existe. Recarga la página." };
  const cambios = { audio_url: null, audio_segundos: null, audio_picos: null, audio_texto: null };
  const { error } = await db.from("productos").update(cambios).eq("id", id);
  if (error) return { error: "No se pudo quitar. Intenta otra vez." };
  await audit(user, "editar", "productos", id, antes, { ...antes, ...cambios });
  done(antes.slug as string);
  return { ok: true, message: "Audio quitado. El vino se ve en la tienda sin la voz de Rafa." };
}
