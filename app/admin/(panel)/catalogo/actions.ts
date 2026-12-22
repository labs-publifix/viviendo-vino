"use server";

import { refresh, updateTag } from "next/cache";
import { audit } from "@/lib/admin/audit";
import { uvasDeTexto, validarPerfil, type PerfilLimpio } from "@/lib/admin/alta-rules";
import grapes from "@/wine-scan/knowledge/grapes.json";
import { slugify, validarKit, validarVino, type KitLinea, type VinoInput } from "@/lib/admin/catalogo-rules";
import { MARGEN_MINIMO_BPS } from "@/lib/admin/pedidos-rules";
import { PAGINAS_CATALOGO, refrescarTienda } from "@/lib/admin/refrescar-tienda";
import { requireAdmin } from "@/lib/admin/session";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Catálogo. Regla de oro (docs/ADMIN.md): todo lo que toca precios, textos, fotos o kits solo lo hace un
// administrador (requireAdmin(["admin"]) en cada acción). El rol Aliado solo lleva el inventario de sus vinos
// (inventario-actions.ts). Cada cambio refresca la tienda y queda auditado.

export type VinoState = { ok?: boolean; message?: string; error?: string; errors?: Record<string, string>; id?: string; margenBajo?: boolean };
export type KitState = { ok?: boolean; message?: string; error?: string; errors?: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAVE_ERROR = "No se pudo guardar. Intenta otra vez.";
const FOTO_MAX = 1.5 * 1024 * 1024;
const VINO_COLS =
  "id, aliado_id, slug, nombre_oficial, productor, categoria_slug, grupo_id, tipo, uva, region, denominacion, anada, volumen_ml, grado_alcohol, precio_centavos, precio_antes_centavos, precio_aliado_centavos, premio, puntuacion, puntuacion_fuente, descripcion, descripcion_aliado, imagen_url, disponible, activo, destacado";

function done(paginas: string[] = []) {
  updateTag("catalogo");
  refrescarTienda([...PAGINAS_CATALOGO, ...paginas]);
  refresh();
}

async function slugLibre(tabla: "productos" | "kits_prearmados", base: string) {
  const { data } = await supabaseAdmin().from(tabla).select("slug");
  const usados = new Set((data ?? []).map((x) => x.slug as string));
  let slug = base || "nuevo";
  for (let n = 2; usados.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Tipo real de la foto por sus primeros bytes (no por lo que diga el navegador). */
function tipoFoto(buf: Uint8Array): { ext: string; type: string } | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: "png", type: "image/png" };
  if (String.fromCharCode(...buf.slice(0, 4)) === "RIFF" && String.fromCharCode(...buf.slice(8, 12)) === "WEBP") return { ext: "webp", type: "image/webp" };
  return null;
}

async function subirFoto(file: File, slug: string): Promise<string | { error: string }> {
  if (file.size > FOTO_MAX) return { error: "La foto pesa demasiado. Usa una de menos de 1.5 MB." };
  const buf = new Uint8Array(await file.arrayBuffer());
  const tipo = tipoFoto(buf);
  if (!tipo) return { error: "La foto tiene que ser JPG, PNG o WebP." };
  const path = `${slug}-${Date.now()}.${tipo.ext}`;
  const storage = supabaseAdmin().storage.from("vinos");
  const { error } = await storage.upload(path, buf, { contentType: tipo.type, upsert: false, cacheControl: "31536000" });
  if (error) {
    console.error("admin/catalogo: no se subió la foto", error.message);
    return { error: "No se pudo subir la foto. Intenta otra vez." };
  }
  return storage.getPublicUrl(path).data.publicUrl;
}

// ---------- Vino (solo admin) ----------

const CAMPOS_VINO = ["nombre_oficial", "productor", "categoria_slug", "tipo", "uva", "region", "denominacion", "anada", "volumen_ml", "grado_alcohol", "precio", "precio_antes", "precio_aliado", "premio", "puntuacion", "puntuacion_fuente", "descripcion", "descripcion_aliado"] as const;

export async function guardarVino(_prev: VinoState, form: FormData): Promise<VinoState> {
  const user = await requireAdmin(["admin"]);
  const db = supabaseAdmin();
  const id = String(form.get("id") ?? "");
  if (id && !UUID.test(id)) return { error: SAVE_ERROR };

  const antes = id ? (await db.from("productos").select(VINO_COLS).eq("id", id).maybeSingle()).data : null;
  if (id && !antes) return { error: "Ese vino ya no existe. Recarga la página." };
  const aliadoId = antes?.aliado_id ?? String(form.get("aliado_id") ?? "");
  if (!UUID.test(aliadoId)) return { errors: { aliado_id: "Elige el aliado." } };

  const [cats, conf] = await Promise.all([
    db.from("categorias").select("slug"),
    db.from("configuracion_comercial").select("margen_minimo_bps").eq("aliado_id", aliadoId).maybeSingle(),
  ]);
  const input = Object.fromEntries(CAMPOS_VINO.map((k) => [k, String(form.get(k) ?? "")])) as VinoInput;
  const margenMinimoBps = (conf.data?.margen_minimo_bps as number | undefined) ?? MARGEN_MINIMO_BPS;
  const v = validarVino(input, {
    categorias: (cats.data ?? []).map((c) => c.slug),
    margenMinimoBps,
    confirmarMargen: form.get("confirmar_margen") === "on",
  });
  // Perfil de sabor (opcional): con él, el vino entra al Quiz IA y a Wine Scan.
  const textos = (k: string) => form.getAll(k).map(String);
  const perfil = validarPerfil(
    {
      cuerpo: String(form.get("perfil_cuerpo") ?? ""),
      acidez: String(form.get("perfil_acidez") ?? ""),
      tanino: String(form.get("perfil_tanino") ?? ""),
      dulzor: String(form.get("perfil_dulzor") ?? ""),
      intensidad: String(form.get("perfil_intensidad") ?? ""),
      rol: String(form.get("perfil_rol") ?? ""),
      aromas: textos("perfil_aromas"),
      ocasiones: textos("perfil_ocasiones"),
      platos: textos("perfil_platos"),
      pais: String(form.get("perfil_pais") ?? ""),
      argumento: String(form.get("perfil_argumento") ?? ""),
    },
    input.tipo,
  );
  if (!v.ok || !perfil.ok) return { errors: { ...(v.ok ? {} : v.errors), ...(perfil.ok ? {} : perfil.errors) }, margenBajo: v.margenBajo };
  const activo = form.get("activo") === "on";
  const destacado = form.get("destacado") === "on";

  const slug = antes?.slug ?? (await slugLibre("productos", slugify(v.data.nombre_oficial)));
  let imagen_url: string | undefined;
  const foto = form.get("foto");
  if (foto instanceof File && foto.size > 0) {
    const r = await subirFoto(foto, slug);
    if (typeof r !== "string") return { errors: { foto: r.error } };
    imagen_url = r;
  }

  const fila = { ...v.data, activo, destacado, ...(imagen_url ? { imagen_url } : {}) };
  let nuevoId = id;
  if (id) {
    const { error } = await db.from("productos").update(fila).eq("id", id);
    if (error) {
      console.error("admin/catalogo: no se guardó el vino", error.code);
      return { error: SAVE_ERROR };
    }
    await audit(user, "editar", "productos", id, antes, { ...antes, ...fila, ...(v.margenBajo ? { margen_bajo_confirmado: true } : {}) });
  } else {
    const { data: max } = await db.from("productos").select("orden").order("orden", { ascending: false }).limit(1);
    const orden = ((max?.[0]?.orden as number | undefined) ?? 0) + 1;
    const { data, error } = await db
      .from("productos")
      .insert({ ...fila, aliado_id: aliadoId, slug, orden, modo_venta: "kit" })
      .select("id")
      .single();
    if (error) {
      console.error("admin/catalogo: no se creó el vino", error.code);
      return { error: SAVE_ERROR };
    }
    nuevoId = data.id;
    await audit(user, "crear", "productos", data.id, null, { ...fila, slug, ...(v.margenBajo ? { margen_bajo_confirmado: true } : {}) });
  }
  if (perfil.data) await guardarPerfil(slug, v.data.nombre_oficial, v.data.tipo, v.data.uva, perfil.data);
  done([`/vinos/${slug}`]);
  return { ok: true, id: nuevoId, message: id ? "Cambios guardados. Ya se ven en la tienda." : "Vino agregado. Ya se ve en la tienda." };
}

/** Guarda el perfil de sabor en wine_profiles (lo leen el Quiz IA y Wine Scan). Si falla, el vino ya quedó guardado. */
async function guardarPerfil(slug: string, nombre: string, tipo: string, uva: string | null, p: PerfilLimpio) {
  const db = supabaseAdmin();
  const { data: antes } = await db.from("wine_profiles").select("lista, perfil_confianza").eq("slug", slug).maybeSingle();
  const fila = {
    slug,
    nombre,
    lista: (antes?.lista as number | undefined) ?? 1,
    grupo: tipo,
    cuerpo: p.cuerpo,
    acidez: p.acidez,
    tanino: p.tanino,
    dulzor: p.dulzor,
    intensidad: p.intensidad,
    familias_aromaticas: p.familias_aromaticas,
    ocasiones: p.ocasiones,
    platos: p.platos,
    rol_kit: p.rol_kit,
    perfil_confianza: (antes?.perfil_confianza as string | undefined) ?? "media",
    uvas: uvasDeTexto(uva, grapes.uvas),
    pais: p.pais,
    argumento: p.argumento,
    activo: true,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db.from("wine_profiles").upsert(fila);
  if (error) console.error("admin/catalogo: no se guardó el perfil de sabor", error.code);
  else updateTag("wine_profiles");
}

/**
 * Elimina un vino del catálogo (solo admin). Solo si nunca se vendió ni se apartó y no está en un kit prearmado; si
 * no, se oculta (para conservar pedidos, finanzas e inventario). Se borran también su perfil y sus movimientos.
 */
export async function eliminarVino(id: string): Promise<{ ok?: boolean; error?: string; message?: string }> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(id)) return { error: "No se pudo eliminar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: antes } = await db.from("productos").select(VINO_COLS).eq("id", id).maybeSingle();
  if (!antes) return { ok: true, message: "Ese vino ya no existe." };
  const { error } = await db.rpc("admin_eliminar_producto", { p_producto: id });
  if (error?.message === "tiene_ventas") return { error: "Este vino ya tiene pedidos, así que no se puede eliminar sin perder ese historial. Apaga “Mostrar en la tienda” para ocultarlo." };
  if (error?.message === "en_kit") return { error: "Este vino está en un kit prearmado. Quítalo del kit (o elimina el kit) antes de eliminarlo." };
  if (error) {
    console.error("admin/catalogo: no se eliminó el vino", error.code);
    return { error: "No se pudo eliminar el vino. Intenta otra vez." };
  }
  await audit(user, "eliminar", "productos", id, antes, null);
  updateTag("wine_profiles");
  done([`/vinos/${antes.slug}`]);
  return { ok: true, message: `Eliminaste “${antes.nombre_oficial}” del catálogo.` };
}

/** Marca o desmarca un vino para "Vinos destacados" de la portada (solo admin). La portada muestra hasta 8. */
export async function marcarDestacado(id: string, destacado: boolean): Promise<{ ok?: boolean; error?: string }> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(id) || typeof destacado !== "boolean") return { error: "No se pudo guardar. Recarga la página." };
  const db = supabaseAdmin();
  const { data: antes } = await db.from("productos").select("id, nombre_oficial, destacado").eq("id", id).maybeSingle();
  if (!antes) return { error: "Ese vino ya no existe. Recarga la página." };
  const { error } = await db.from("productos").update({ destacado }).eq("id", id);
  if (error) {
    console.error("admin/catalogo: no se marcó el destacado", error.code);
    return { error: error.code === "42703" ? "Falta correr el SQL de vinos destacados en la base." : SAVE_ERROR };
  }
  await audit(user, "editar", "productos", id, { destacado: antes.destacado }, { destacado });
  done(["/"]);
  return { ok: true };
}

// ---------- Kit prearmado (solo admin) ----------

export async function guardarKit(_prev: KitState, form: FormData): Promise<KitState> {
  const user = await requireAdmin(["admin"]);
  const db = supabaseAdmin();
  const id = String(form.get("id") ?? "");
  if (id && !UUID.test(id)) return { error: SAVE_ERROR };
  const nombre = String(form.get("nombre") ?? "").replace(/\s+/g, " ").trim();
  const descripcion = String(form.get("descripcion") ?? "").trim();
  const activo = form.get("activo") === "on";
  const errors: Record<string, string> = {};
  if (nombre.length < 3 || nombre.length > 80) errors.nombre = "Escribe el nombre del kit.";
  if (descripcion.length > 300) errors.descripcion = "Usa máximo 300 caracteres.";
  let lineas: KitLinea[] = [];
  try {
    lineas = (JSON.parse(String(form.get("items") ?? "[]")) as KitLinea[]).map((l) => ({ productoId: String(l.productoId), cantidad: Number(l.cantidad) }));
  } catch {
    errors.items = "Revisa las botellas del kit.";
  }
  if (Object.keys(errors).length) return { errors };

  const antes = id ? (await db.from("kits_prearmados").select("id, aliado_id, slug, nombre, descripcion, activo").eq("id", id).maybeSingle()).data : null;
  if (id && !antes) return { error: "Ese kit ya no existe. Recarga la página." };
  const aliadoId = antes?.aliado_id ?? String(form.get("aliado_id") ?? "");
  if (!UUID.test(aliadoId)) return { errors: { aliado_id: "Elige el aliado." } };

  const { data: vinos } = await db.from("productos").select("id, activo, aliado_id, nombre_oficial").eq("aliado_id", aliadoId);
  const problema = validarKit(
    lineas,
    (vinos ?? []).map((x) => ({ id: x.id, activo: x.activo, aliadoId: x.aliado_id })),
    aliadoId,
  );
  if (problema) return { errors: { items: problema } };
  const nombreDe = new Map((vinos ?? []).map((x) => [x.id as string, x.nombre_oficial as string]));
  const limpias = lineas.filter((l) => l.cantidad > 0);
  const resumen = limpias.map((l) => `${l.cantidad}× ${nombreDe.get(l.productoId)}`).join(", ");
  const itemsAntes = id ? ((await db.from("kits_prearmados_items").select("producto_id, cantidad").eq("kit_id", id)).data ?? []).map((x) => `${x.cantidad}× ${nombreDe.get(x.producto_id)}`).join(", ") : null;

  // Foto (opcional): ya viene recortada a 880×660 desde el navegador; aquí se revisa tipo y peso.
  const slug = antes?.slug ?? (await slugLibre("kits_prearmados", slugify(nombre)));
  let imagen_url: string | undefined;
  const foto = form.get("foto");
  if (foto instanceof File && foto.size > 0) {
    const r = await subirFoto(foto, `kit-${slug}`);
    if (typeof r !== "string") return { errors: { foto: r.error } };
    imagen_url = r;
  }

  let kitId = id;
  if (id) {
    const { error } = await db.from("kits_prearmados").update({ nombre, descripcion: descripcion || null, activo, ...(imagen_url ? { imagen_url } : {}) }).eq("id", id);
    if (error) return { error: SAVE_ERROR };
  } else {
    const { data: max } = await db.from("kits_prearmados").select("orden").order("orden", { ascending: false }).limit(1);
    const { data, error } = await db
      .from("kits_prearmados")
      .insert({ aliado_id: aliadoId, slug, nombre, descripcion: descripcion || null, activo, orden: ((max?.[0]?.orden as number | undefined) ?? 0) + 1, ...(imagen_url ? { imagen_url } : {}) })
      .select("id")
      .single();
    if (error) return { error: SAVE_ERROR };
    kitId = data.id;
  }
  // Las botellas se reemplazan en una sola transacción (la base vuelve a validar cantidad y aliado).
  const { error: e2 } = await db.rpc("admin_guardar_kit_items", { p_kit: kitId, p_items: limpias.map((l) => ({ producto_id: l.productoId, cantidad: l.cantidad })) });
  if (e2) {
    console.error("admin/catalogo: no se guardaron las botellas del kit", e2.code);
    if (!id) await db.from("kits_prearmados").delete().eq("id", kitId);
    return { error: "No se pudieron guardar las botellas del kit. Revisa que sean de 2 a 24 botellas de este aliado." };
  }
  await audit(
    user,
    id ? "editar" : "crear",
    "kits_prearmados",
    kitId,
    antes ? { nombre: antes.nombre, descripcion: antes.descripcion, activo: antes.activo, items: itemsAntes } : null,
    { nombre, descripcion: descripcion || null, activo, items: resumen, ...(imagen_url ? { imagen_url } : {}) },
  );
  done();
  return { ok: true, message: id ? "Kit guardado. Ya se ve en la tienda." : "Kit agregado. Ya se ve en la tienda." };
}

/**
 * Elimina un kit prearmado (solo admin). Los pedidos guardan su propia copia de botellas y precios, así que
 * borrar el kit no cambia ningún pedido ni las finanzas. Sus botellas se borran con él (on delete cascade).
 */
export async function eliminarKit(id: string): Promise<KitState> {
  const user = await requireAdmin(["admin"]);
  if (!UUID.test(id)) return { error: SAVE_ERROR };
  const db = supabaseAdmin();
  const { data: kit } = await db.from("kits_prearmados").select("id, nombre, descripcion, activo").eq("id", id).maybeSingle();
  if (!kit) return { ok: true, message: "Ese kit ya no existe." };
  const { data: vinos } = await db.from("productos").select("id, nombre_oficial");
  const nombreDe = new Map((vinos ?? []).map((x) => [x.id as string, x.nombre_oficial as string]));
  const items = ((await db.from("kits_prearmados_items").select("producto_id, cantidad").eq("kit_id", id)).data ?? []).map((x) => `${x.cantidad}× ${nombreDe.get(x.producto_id)}`).join(", ");
  const { error } = await db.from("kits_prearmados").delete().eq("id", id);
  if (error) {
    console.error("admin/catalogo: no se eliminó el kit", error.code);
    return { error: "No se pudo eliminar el kit. Intenta otra vez." };
  }
  await audit(user, "eliminar", "kits_prearmados", id, { nombre: kit.nombre, descripcion: kit.descripcion, activo: kit.activo, items }, null);
  done();
  return { ok: true, message: `Eliminaste el kit “${kit.nombre}”. Ya no aparece en la tienda.` };
}
