import type { Metadata } from "next";
import { listoParaPublicar, pasosAlta } from "@/lib/admin/alta-rules";
import { bpsATexto } from "@/lib/admin/catalogo-rules";
import { MARGEN_MINIMO_BPS } from "@/lib/admin/pedidos-rules";
import { requireAdmin } from "@/lib/admin/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { AliadosManager, type AliadoRow } from "./AliadosManager";

export const metadata: Metadata = { title: "Aliados · Configuración" };

async function getAliados(): Promise<AliadoRow[]> {
  const db = supabaseAdmin();
  const [aliados, conf, datos, productos, personas, perfiles, pedidos, transferencias] = await Promise.all([
    db.from("aliados").select("id, nombre, nombre_publico, descripcion_publica, ciudad, estado, codigo_postal_origen, activo, baja_at, created_at").order("created_at"),
    db.from("configuracion_comercial").select("aliado_id, plazo_preparacion_dias, plazo_entrega_texto, margen_minimo_bps"),
    db.from("aliados_datos").select("aliado_id, razon_social, rfc, contacto_nombre, contacto_telefono, contacto_email, clabe, notas"),
    db.from("productos").select("aliado_id, activo, slug, existencias, imagen_url"),
    db.from("admin_usuarios").select("aliado_id, activo").eq("rol", "aliado"),
    db.from("wine_profiles").select("slug").eq("activo", true),
    db.from("pedidos").select("aliado_id").limit(10000),
    db.from("transferencias").select("aliado_id"),
  ]);
  const conHistorial = new Set([...(pedidos.data ?? []), ...(transferencias.data ?? [])].map((x) => x.aliado_id as string));
  const conPerfil = new Set((perfiles.data ?? []).map((x) => x.slug as string));
  if (aliados.error) throw new Error("No se pudieron leer los aliados.");
  const c = new Map((conf.data ?? []).map((x) => [x.aliado_id, x]));
  const d = new Map((datos.data ?? []).map((x) => [x.aliado_id, x]));
  return (aliados.data ?? []).map((a) => {
    const cc = c.get(a.id);
    const dd = d.get(a.id);
    const vinos = (productos.data ?? []).filter((p) => p.aliado_id === a.id && p.activo);
    const estado = {
      alias: Boolean(a.nombre_publico?.trim()),
      presentacion: Boolean(a.descripcion_publica?.trim()),
      plazo: Boolean(cc?.plazo_entrega_texto?.trim()),
      clabe: Boolean(dd?.clabe),
      personas: (personas.data ?? []).filter((p) => p.aliado_id === a.id && p.activo).length,
      vinos: vinos.length,
      botellas: vinos.reduce((s, p) => s + Math.max(0, Number(p.existencias ?? 0)), 0),
      conFoto: vinos.filter((p) => p.imagen_url).length,
      conPerfil: vinos.filter((p) => conPerfil.has(p.slug as string)).length,
      cpOrigen: Boolean(a.codigo_postal_origen),
    };
    return {
      baja: Boolean(a.baja_at),
      vendio: conHistorial.has(a.id),
      pasos: pasosAlta(estado),
      listo: listoParaPublicar(estado),
      id: a.id,
      nombre: a.nombre,
      nombre_publico: a.nombre_publico ?? "",
      descripcion_publica: a.descripcion_publica ?? "",
      ciudad: a.ciudad ?? "",
      estado: a.estado ?? "",
      codigo_postal_origen: a.codigo_postal_origen ?? "",
      margen_minimo: bpsATexto(cc?.margen_minimo_bps ?? MARGEN_MINIMO_BPS),
      activo: a.activo,
      vinos: (productos.data ?? []).filter((p) => p.aliado_id === a.id && p.activo).length,
      personas: (personas.data ?? []).filter((p) => p.aliado_id === a.id && p.activo).length,
      plazo_dias: cc?.plazo_preparacion_dias != null ? String(cc.plazo_preparacion_dias) : "",
      plazo_texto: cc?.plazo_entrega_texto ?? "",
      razon_social: dd?.razon_social ?? "",
      rfc: dd?.rfc ?? "",
      contacto_nombre: dd?.contacto_nombre ?? "",
      contacto_telefono: dd?.contacto_telefono ?? "",
      contacto_email: dd?.contacto_email ?? "",
      clabe: dd?.clabe ?? "",
      notas: dd?.notas ?? "",
    };
  });
}

export default async function Page() {
  await requireAdmin(["admin"]);
  return <AliadosManager aliados={await getAliados()} />;
}
