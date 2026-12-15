"use server";

import { refresh, updateTag } from "next/cache";
import { audit } from "@/lib/admin/audit";
import { slugify, validarAliado, type AliadoInput } from "@/lib/admin/catalogo-rules";
import { PAGINAS_CATALOGO, refrescarTienda } from "@/lib/admin/refrescar-tienda";
import { closeSessions, requireAdmin } from "@/lib/admin/session";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Configuración → Aliados (solo admin): alta y edición del aliado (empresa, margen mínimo, condiciones y datos
// privados) y pausa. Modelo broker: el aliado no paga comisión; Viviendo Vino fija un margen mínimo sobre los
// precios acordados. Es dinero: solo un administrador lo cambia, y queda en la auditoría.

export type AliadoState = { ok?: boolean; message?: string; error?: string; errors?: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CAMPOS = ["nombre", "nombre_publico", "descripcion_publica", "ciudad", "estado", "codigo_postal_origen", "margen_minimo", "plazo_dias", "plazo_texto", "razon_social", "rfc", "contacto_nombre", "contacto_telefono", "contacto_email", "clabe", "notas"] as const;
/** En la auditoría la CLABE se guarda enmascarada. */
const enmascarar = (o: Record<string, unknown>) => ({ ...o, clabe: typeof o.clabe === "string" && o.clabe ? `•••• ${o.clabe.slice(-4)}` : o.clabe ?? null });

async function leer(id: string) {
  const db = supabaseAdmin();
  const [a, c, d] = await Promise.all([
    db.from("aliados").select("id, slug, nombre, nombre_publico, descripcion_publica, ciudad, estado, codigo_postal_origen, activo").eq("id", id).maybeSingle(),
    db.from("configuracion_comercial").select("plazo_preparacion_dias, plazo_entrega_texto, margen_minimo_bps").eq("aliado_id", id).maybeSingle(),
    db.from("aliados_datos").select("razon_social, rfc, contacto_nombre, contacto_telefono, contacto_email, clabe, notas").eq("aliado_id", id).maybeSingle(),
  ]);
  return a.data ? { ...a.data, ...(c.data ?? {}), ...(d.data ?? {}) } : null;
}

export async function guardarAliado(_prev: AliadoState, form: FormData): Promise<AliadoState> {
  const user = await requireAdmin(["admin"]);
  const id = String(form.get("id") ?? "");
  if (id && !UUID.test(id)) return { error: "No se pudo guardar. Recarga la página." };
  const input = Object.fromEntries(CAMPOS.map((k) => [k, String(form.get(k) ?? "")])) as AliadoInput;
  const v = validarAliado(input);
  if (!v.ok) return { errors: v.errors };
  const { privados, plazo_preparacion_dias, plazo_entrega_texto, margen_minimo_bps, ...empresa } = v.data;
  const db = supabaseAdmin();
  const ahora = new Date().toISOString();

  try {
    if (id) {
      const antes = await leer(id);
      if (!antes) return { error: "Ese aliado ya no existe. Recarga la página." };
      const r1 = await db.from("aliados").update(empresa).eq("id", id);
      if (r1.error) throw new Error(r1.error.code);
      const r2 = await db.from("configuracion_comercial").upsert({ aliado_id: id, plazo_preparacion_dias, plazo_entrega_texto, margen_minimo_bps, updated_at: ahora });
      if (r2.error) throw new Error(r2.error.code);
      const r3 = await db.from("aliados_datos").upsert({ aliado_id: id, ...privados, updated_at: ahora });
      if (r3.error) throw new Error(r3.error.code);
      await audit(user, "editar", "aliados", id, enmascarar(antes), enmascarar({ ...empresa, plazo_preparacion_dias, plazo_entrega_texto, margen_minimo_bps, ...privados }));
    } else {
      // Slug interno único a partir del nombre (no se muestra en la tienda).
      const base = slugify(empresa.nombre) || "aliado";
      const { data: existentes } = await db.from("aliados").select("slug");
      const usados = new Set((existentes ?? []).map((x) => x.slug as string));
      let slug = base;
      for (let n = 2; usados.has(slug); n++) slug = `${base}-${n}`;
      // Nace sin verse en la tienda: se publica cuando tiene alias, vinos con precio y existencias (pausarAliado).
      const { data, error } = await db.from("aliados").insert({ ...empresa, slug, activo: false }).select("id").single();
      if (error) throw new Error(error.code);
      const r2 = await db.from("configuracion_comercial").insert({ aliado_id: data.id, plazo_preparacion_dias, plazo_entrega_texto, margen_minimo_bps });
      if (r2.error) throw new Error(r2.error.code);
      const r3 = await db.from("aliados_datos").insert({ aliado_id: data.id, ...privados });
      if (r3.error) throw new Error(r3.error.code);
      await audit(user, "crear", "aliados", data.id, null, enmascarar({ ...empresa, plazo_preparacion_dias, plazo_entrega_texto, margen_minimo_bps, ...privados }));
    }
  } catch (e) {
    console.error("admin/aliados: no se guardó", (e as Error).message);
    return { error: "No se pudo guardar. Intenta otra vez." };
  }
  // El alias y la presentación se ven en la portada, el armador y las fichas.
  updateTag("catalogo");
  refrescarTienda(PAGINAS_CATALOGO);
  refresh();
  return { ok: true, message: id ? "Cambios guardados." : `Listo, ${empresa.nombre} quedó dado de alta como “${empresa.nombre_publico}”, todavía sin verse en la tienda. Carga sus vinos en Catálogo (con precio acordado, precio al público y existencias), revisa su código postal de origen e invita a su gente en Equipo; después publícalo aquí.` };
}

export async function pausarAliado(id: string, activo: boolean): Promise<{ ok?: boolean; error?: string; message?: string }> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(id)) return { error: "No se pudo guardar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: a } = await db.from("aliados").select("nombre, nombre_publico, activo, baja_at, codigo_postal_origen").eq("id", id).maybeSingle();
  if (!a) return { error: "Ese aliado ya no existe." };
  if (activo && a.baja_at) {
    // Reactivar a un aliado dado de baja: sus vinos y kits (que la baja ocultó) vuelven a mostrarse.
    await db.from("productos").update({ activo: true }).eq("aliado_id", id);
    await db.from("kits_prearmados").update({ activo: true }).eq("aliado_id", id);
  }
  if (activo) {
    // Publicar: solo con lo necesario para vender (alias, vinos con precio, existencias y CP de origen de sus envíos).
    const { data: vinos } = await db.from("productos").select("existencias, precio_aliado_centavos").eq("aliado_id", id).eq("activo", true);
    const conPrecio = (vinos ?? []).filter((v) => v.precio_aliado_centavos !== null);
    const botellas = conPrecio.reduce((s, v) => s + Math.max(0, Number(v.existencias ?? 0)), 0);
    if (!String(a.nombre_publico ?? "").trim()) return { error: "Antes de publicarlo, escribe su nombre en la tienda (Editar)." };
    if (!conPrecio.length) return { error: "Antes de publicarlo, carga al menos un vino con precio acordado en Catálogo." };
    if (botellas < 1) return { error: "Antes de publicarlo necesita al menos una botella en existencia." };
    if (!a.codigo_postal_origen) return { error: "Antes de publicarlo, escribe el código postal de donde salen sus envíos (Editar)." };
  }
  // Reactivar a un aliado dado de baja lo regresa a la tienda; su gente sigue sin acceso hasta devolvérselo en Equipo.
  const { error } = await db.from("aliados").update(activo ? { activo, baja_at: null } : { activo }).eq("id", id);
  if (error) return { error: "No se pudo guardar. Intenta otra vez." };
  await audit(user, activo ? "reactivar" : "pausar", "aliados", id, { nombre: a.nombre, activo: a.activo }, { nombre: a.nombre, activo });
  // Pausado, sus grupos y vinos dejan de verse en la tienda.
  updateTag("catalogo");
  refrescarTienda(PAGINAS_CATALOGO);
  refresh();
  return { ok: true, ...(activo ? { message: `Listo: “${a.nombre_publico}” ya se ve en la tienda.` } : {}) };
}

/** Pedidos de un aliado que todavía hay que surtir o cobrar: con ellos no se puede dar de baja. */
async function pedidosEnCurso(id: string): Promise<number> {
  const { data } = await supabaseAdmin().from("pedidos").select("estado, reserva_expira_at").eq("aliado_id", id).in("estado", ["pendiente_pago", "pagado", "preparando", "enviado"]);
  return (data ?? []).filter((p) => p.estado !== "pendiente_pago" || (p.reserva_expira_at && Date.parse(p.reserva_expira_at) > Date.now())).length;
}

/**
 * Dar de baja: deja de vender para siempre (se puede reactivar). Sale de la tienda, sus vinos y kits se ocultan y su
 * gente pierde el acceso al panel. Pedidos, pagos y transferencias se conservan. No se puede con pedidos en curso.
 */
export async function darDeBajaAliado(id: string): Promise<{ ok?: boolean; error?: string; message?: string }> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(id)) return { error: "No se pudo guardar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: a } = await db.from("aliados").select("nombre, activo, baja_at").eq("id", id).maybeSingle();
  if (!a) return { error: "Ese aliado ya no existe." };
  const enCurso = await pedidosEnCurso(id);
  if (enCurso) return { error: `${a.nombre} tiene ${enCurso} ${enCurso === 1 ? "pedido" : "pedidos"} sin entregar. Termínalos o cancélalos antes de darlo de baja; mientras tanto puedes suspenderlo.` };
  try {
    const ahora = new Date().toISOString();
    const r1 = await db.from("aliados").update({ activo: false, baja_at: ahora }).eq("id", id);
    if (r1.error) throw new Error(r1.error.code);
    const r2 = await db.from("productos").update({ activo: false }).eq("aliado_id", id);
    if (r2.error) throw new Error(r2.error.code);
    const r3 = await db.from("kits_prearmados").update({ activo: false }).eq("aliado_id", id);
    if (r3.error) throw new Error(r3.error.code);
    const { data: gente } = await db.from("admin_usuarios").select("id").eq("aliado_id", id).eq("activo", true);
    if (gente?.length) {
      const r4 = await db.from("admin_usuarios").update({ activo: false }).eq("aliado_id", id);
      if (r4.error) throw new Error(r4.error.code);
      for (const g of gente) await closeSessions(g.id as string);
    }
    await audit(user, "dar_de_baja", "aliados", id, { nombre: a.nombre, activo: a.activo, baja_at: a.baja_at }, { nombre: a.nombre, activo: false, baja_at: ahora, personas_sin_acceso: gente?.length ?? 0 });
  } catch (e) {
    console.error("admin/aliados: no se pudo dar de baja", (e as Error).message);
    return { error: "No se pudo dar de baja. Intenta otra vez." };
  }
  updateTag("catalogo");
  refrescarTienda(PAGINAS_CATALOGO);
  refresh();
  return { ok: true, message: `${a.nombre} quedó dado de baja: ya no se ve en la tienda y su gente ya no entra al panel. Su historial se conserva.` };
}

/**
 * Eliminar: borra al aliado y todo lo suyo (vinos, kits, datos y su gente del panel). Solo si nunca tuvo pedidos ni
 * transferencias; si los tuvo, se da de baja para conservar el historial. Hay que escribir su nombre para confirmar.
 */
export async function eliminarAliado(id: string, confirmacion: string): Promise<{ ok?: boolean; error?: string; message?: string }> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(id)) return { error: "No se pudo eliminar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: a } = await db.from("aliados").select("nombre, nombre_publico, slug").eq("id", id).maybeSingle();
  if (!a) return { ok: true, message: "Ese aliado ya no existe." };
  if (confirmacion.trim().toLowerCase() !== String(a.nombre).trim().toLowerCase()) return { error: `Para eliminarlo, escribe su nombre exacto: ${a.nombre}.` };
  const { count: vinos } = await db.from("productos").select("id", { count: "exact", head: true }).eq("aliado_id", id);
  const { error } = await db.rpc("admin_eliminar_aliado", { p_aliado: id });
  if (error?.message === "tiene_pedidos" || error?.message === "tiene_transferencias") {
    return { error: `${a.nombre} ya tiene ${error.message === "tiene_pedidos" ? "pedidos" : "transferencias"} registrados, así que no se puede eliminar sin perder ese historial. Dalo de baja.` };
  }
  if (error) {
    console.error("admin/aliados: no se pudo eliminar", error.code);
    return { error: "No se pudo eliminar. Intenta otra vez." };
  }
  await audit(user, "eliminar", "aliados", id, { nombre: a.nombre, nombre_publico: a.nombre_publico, slug: a.slug, vinos: vinos ?? 0 }, null);
  updateTag("catalogo");
  updateTag("wine_profiles");
  refrescarTienda(PAGINAS_CATALOGO);
  refresh();
  return { ok: true, message: `Eliminaste a ${a.nombre} y sus ${vinos ?? 0} vinos.` };
}
