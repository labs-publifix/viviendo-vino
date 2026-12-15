"use server";

import { refresh, updateTag } from "next/cache";
import { audit } from "@/lib/admin/audit";
import { PAGINAS_CATALOGO, refrescarTienda } from "@/lib/admin/refrescar-tienda";
import { requireAdmin } from "@/lib/admin/session";
import { validarConfigEnvio, validarTarifa, type TarifaInput } from "@/lib/envio/rules";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Configuración → Envíos (solo admin): umbral de envío gratis, apoyo al aliado, tope de botellas, encendido de la venta
// por botella y tablas de envío (estándar y propias de un aliado). Es dinero: queda en la auditoría.

export type EnvioState = { ok?: boolean; message?: string; error?: string; errors?: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function despuesDeCambiar() {
  // El umbral y las tablas se ven en la portada, el catálogo, las fichas y el carrito.
  updateTag("envios");
  updateTag("catalogo");
  refrescarTienda(PAGINAS_CATALOGO);
  refresh();
}

export async function guardarConfigEnvio(_prev: EnvioState, form: FormData): Promise<EnvioState> {
  const user = await requireAdmin(["admin"]);
  const v = validarConfigEnvio({ umbral: String(form.get("umbral") ?? ""), apoyo: String(form.get("apoyo") ?? ""), max: String(form.get("max") ?? "") });
  if (!v.ok) return { errors: v.errors };
  const venta = form.get("venta_por_botella") === "on";
  const db = supabaseAdmin();
  const { data: antes } = await db.from("configuracion_envios").select("venta_por_botella, umbral_centavos, apoyo_bps, max_botellas").eq("id", true).maybeSingle();
  // Un tope más alto que la tabla haría imposible cobrar el envío de los pedidos grandes.
  const { data: filas } = await db.from("tarifas_envio").select("aliado_id, hasta_botellas");
  const topes = new Map<string, number>();
  for (const f of filas ?? []) topes.set(String(f.aliado_id ?? ""), Math.max(topes.get(String(f.aliado_id ?? "")) ?? 0, Number(f.hasta_botellas)));
  const corta = [...topes.values()].some((t) => t < v.config.maxBotellas);
  if (corta) return { errors: { max: "Hay tablas de envío que no llegan a ese número de botellas. Amplíalas primero." } };
  const nuevo = { venta_por_botella: venta, umbral_centavos: v.config.umbralCentavos, apoyo_bps: v.config.apoyoBps, max_botellas: v.config.maxBotellas };
  const { error } = await db.from("configuracion_envios").upsert({ id: true, ...nuevo, updated_at: new Date().toISOString(), updated_by: user.id });
  if (error) {
    console.error("admin/envios: no se guardó la configuración", error.code);
    return { error: "No se pudo guardar. Intenta otra vez." };
  }
  await audit(user, "editar", "configuracion_envios", null, antes ?? null, nuevo);
  despuesDeCambiar();
  return { ok: true, message: "Cambios guardados. La tienda ya usa estos valores." };
}

export async function guardarTabla(aliadoId: string | null, filas: TarifaInput[]): Promise<EnvioState> {
  const user = await requireAdmin(["admin"]);
  if (aliadoId !== null && !UUID.test(aliadoId)) return { error: "No se pudo guardar. Recarga la página." };
  if (!Array.isArray(filas) || filas.length > 48) return { error: "No se pudo guardar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: cfg } = await db.from("configuracion_envios").select("max_botellas").eq("id", true).maybeSingle();
  const max = Number(cfg?.max_botellas ?? 24);
  const v = validarTarifa(filas.map((f) => ({ hasta: String(f?.hasta ?? ""), cobro: String(f?.cobro ?? ""), costo: String(f?.costo ?? "") })), max);
  if (!v.ok) return { error: v.error };
  const sel = db.from("tarifas_envio").select("hasta_botellas, cobro_centavos, costo_centavos");
  const { data: antes } = await (aliadoId ? sel.eq("aliado_id", aliadoId) : sel.is("aliado_id", null));
  const del = db.from("tarifas_envio").delete();
  const r1 = await (aliadoId ? del.eq("aliado_id", aliadoId) : del.is("aliado_id", null));
  if (r1.error) return { error: "No se pudo guardar. Intenta otra vez." };
  const ahora = new Date().toISOString();
  const r2 = await db.from("tarifas_envio").insert(v.tabla.map((t) => ({ aliado_id: aliadoId, hasta_botellas: t.hastaBotellas, cobro_centavos: t.cobroCentavos, costo_centavos: t.costoCentavos, updated_at: ahora })));
  if (r2.error) {
    console.error("admin/envios: no se guardó la tabla", r2.error.code);
    // Sin tabla, la tienda no podría cobrar el envío: se restaura la anterior.
    if (antes?.length) await db.from("tarifas_envio").insert(antes.map((t) => ({ ...t, aliado_id: aliadoId })));
    return { error: "No se pudo guardar. Intenta otra vez." };
  }
  await audit(user, "editar", "tarifas_envio", aliadoId, antes ?? null, v.tabla);
  despuesDeCambiar();
  return { ok: true, message: aliadoId ? "Tabla del aliado guardada." : "Tabla estándar guardada." };
}

/** El aliado vuelve a usar la tabla estándar. */
export async function quitarTablaPropia(aliadoId: string): Promise<EnvioState> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(aliadoId)) return { error: "No se pudo guardar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: antes } = await db.from("tarifas_envio").select("hasta_botellas, cobro_centavos, costo_centavos").eq("aliado_id", aliadoId);
  const { error } = await db.from("tarifas_envio").delete().eq("aliado_id", aliadoId);
  if (error) return { error: "No se pudo guardar. Intenta otra vez." };
  await audit(user, "eliminar", "tarifas_envio", aliadoId, antes ?? null, null);
  despuesDeCambiar();
  return { ok: true, message: "Listo: el aliado usa la tabla estándar." };
}
