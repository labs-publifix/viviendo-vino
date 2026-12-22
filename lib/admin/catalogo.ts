import "server-only";
import { KIT_IMAGES } from "@/lib/catalog/media";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { MARGEN_MINIMO_BPS } from "./pedidos-rules";
import type { AdminUser } from "./session";

// Catálogo en el panel: lee con la secret key todo lo que la tienda no ve (vinos ocultos, texto del aliado).
// El rol Aliado solo recibe sus propios vinos.

const COLS_VINO_PANEL =
  "id, aliado_id, slug, nombre_oficial, productor, categoria_slug, tipo, uva, region, denominacion, anada, volumen_ml, grado_alcohol, precio_centavos, precio_antes_centavos, precio_aliado_centavos, premio, descripcion, descripcion_aliado, imagen_url, disponible, existencias, activo, orden";

export type VinoPanel = {
  id: string;
  aliadoId: string;
  aliado: string;
  slug: string;
  nombre: string;
  productor: string;
  categoria: string;
  categoriaSlug: string;
  tipo: string;
  uva: string;
  region: string;
  denominacion: string;
  anada: string;
  volumen: string;
  grado: string;
  /** Precio final en la tienda. Para el rol Aliado es null: no ve el precio público. */
  precioCentavos: number | null;
  precioAntesCentavos: number | null;
  /** Precio acordado con el aliado (lo que recibe por botella). */
  precioAliadoCentavos: number | null;
  /** Margen mínimo de Viviendo Vino para el aliado de este vino (solo admin). */
  margenMinimoBps: number | null;
  premio: string;
  puntuacion: string;
  puntuacionFuente: string;
  descripcion: string;
  descripcionAliado: string;
  imagen: string | null;
  disponible: boolean;
  /** Botellas en bodega (la verdad del inventario). */
  existencias: number;
  /** Botellas apartadas en pagos en curso (siguen en bodega, pero no se pueden vender a nadie más). */
  apartadas: number;
  activo: boolean;
  /** Marcado para "Vinos destacados" de la portada. */
  destacado: boolean;
  kits: string[];
};
export type KitPanel = {
  id: string;
  aliadoId: string;
  slug: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  orden: number;
  /** Foto que ve la tienda: la subida desde el panel o, si no hay, la original del código. */
  imagen: string | null;
  items: { productoId: string; cantidad: number }[];
};


function check<T>(r: { data: T[] | null; error: { code?: string } | null }, what: string): T[] {
  if (r.error) {
    console.error(`admin/catalogo: no se pudo leer ${what}`, r.error.code);
    throw new Error(`No se pudo leer ${what}.`);
  }
  return r.data ?? [];
}

export async function getCatalogoPanel(user: AdminUser) {
  const db = supabaseAdmin();
  const soloSuyos = user.rol === "aliado";
  // Atención consulta el inventario: ve el precio público, no el acordado con el aliado.
  const veAcordado = user.rol !== "atencion";
  if (soloSuyos && !user.aliadoId) return { vinos: [], categorias: [], kits: [], aliados: [] };

  let qp = db
    .from("productos")
    .select(`${COLS_VINO_PANEL}, destacado, puntuacion, puntuacion_fuente`)
    .order("orden");
  let qk = db.from("kits_prearmados").select("id, aliado_id, slug, nombre, descripcion, activo, orden, imagen_url").order("orden");
  let qa = db.from("aliados").select("id, nombre, nombre_publico, activo").order("nombre");
  if (soloSuyos) {
    qp = qp.eq("aliado_id", user.aliadoId!);
    qk = qk.eq("aliado_id", user.aliadoId!);
    qa = qa.eq("id", user.aliadoId!);
  }
  const [p, c, k, i, a, cc, ap] = await Promise.all([
    // Sin la migración de la calificación (20261224000000), se lee sin esas columnas.
    qp.then((r) => {
      if (r.error?.code !== "42703") return r;
      const q = db.from("productos").select(`${COLS_VINO_PANEL}, destacado`).order("orden");
      return soloSuyos ? q.eq("aliado_id", user.aliadoId!) : q;
    }),
    db.from("categorias").select("slug, nombre, orden").order("orden"),
    qk,
    db.from("kits_prearmados_items").select("kit_id, producto_id, cantidad"),
    qa,
    db.from("configuracion_comercial").select("aliado_id, margen_minimo_bps"),
    db.rpc("admin_apartados"),
  ]);
  if (ap.error) console.error("admin/catalogo: no se pudieron leer los apartados", ap.error.code);
  const apartadas = new Map(((ap.data ?? []) as { producto_id: string; apartadas: number }[]).map((x) => [x.producto_id, Number(x.apartadas)]));
  const margenDe = new Map((cc.data ?? []).map((x) => [x.aliado_id as string, x.margen_minimo_bps as number]));
  const productos = check(p, "los vinos");
  const categorias = check(c, "las categorías");
  const kitsRows = check(k, "los kits");
  const items = check(i, "las botellas de los kits");
  const aliados = check(a, "los aliados");

  // En el panel se ve el nombre real y, al lado, el alias con el que se presenta en la tienda.
  const etiqueta = (x: { nombre: string; nombre_publico?: string | null; activo: boolean }) =>
    `${x.nombre}${x.nombre_publico ? ` · ${x.nombre_publico}` : ""}${x.activo ? "" : " (no se ve en la tienda)"}`;
  const aliadoNombre = new Map(aliados.map((x) => [x.id as string, etiqueta(x as { nombre: string; nombre_publico?: string | null; activo: boolean })]));
  const catNombre = new Map(categorias.map((x) => [x.slug as string, x.nombre as string]));
  const kitNombre = new Map(kitsRows.map((x) => [x.id as string, x.nombre as string]));
  const kitsDe = new Map<string, string[]>();
  for (const it of items) if (kitNombre.has(it.kit_id)) kitsDe.set(it.producto_id, [...(kitsDe.get(it.producto_id) ?? []), kitNombre.get(it.kit_id)!]);
  const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v));

  const vinos: VinoPanel[] = productos.map((x) => {
    return {
      id: x.id,
      aliadoId: x.aliado_id,
      aliado: aliadoNombre.get(x.aliado_id) ?? "",
      slug: x.slug,
      nombre: x.nombre_oficial,
      productor: x.productor,
      categoria: catNombre.get(x.categoria_slug) ?? x.categoria_slug,
      categoriaSlug: x.categoria_slug,
      tipo: x.tipo,
      uva: txt(x.uva),
      region: txt(x.region),
      denominacion: txt(x.denominacion),
      anada: txt(x.anada),
      volumen: txt(x.volumen_ml),
      grado: txt(x.grado_alcohol),
      precioCentavos: soloSuyos ? null : x.precio_centavos,
      precioAntesCentavos: soloSuyos ? null : (x.precio_antes_centavos ?? null),
      precioAliadoCentavos: veAcordado ? (x.precio_aliado_centavos ?? null) : null,
      margenMinimoBps: soloSuyos ? null : (margenDe.get(x.aliado_id) ?? MARGEN_MINIMO_BPS),
      premio: txt(x.premio),
      puntuacion: txt((x as { puntuacion?: number | null }).puntuacion),
      puntuacionFuente: txt((x as { puntuacion_fuente?: string | null }).puntuacion_fuente),
      descripcion: x.descripcion,
      descripcionAliado: soloSuyos || !veAcordado ? "" : txt(x.descripcion_aliado),
      imagen: x.imagen_url ?? null,
      disponible: x.disponible,
      existencias: Number(x.existencias ?? 0),
      apartadas: apartadas.get(x.id) ?? 0,
      activo: x.activo,
      destacado: (x as { destacado?: boolean | null }).destacado === true,
      kits: kitsDe.get(x.id) ?? [],
    };
  });
  return {
    vinos,
    categorias: categorias.map((x) => ({ slug: x.slug as string, nombre: x.nombre as string })),
    kits: kitsRows.map((x) => ({
      id: x.id,
      aliadoId: x.aliado_id,
      slug: x.slug,
      nombre: x.nombre,
      descripcion: txt(x.descripcion),
      activo: x.activo,
      orden: x.orden,
      imagen: (x.imagen_url as string | null) ?? KIT_IMAGES[x.slug as string] ?? null,
      items: items.filter((it) => it.kit_id === x.id).map((it) => ({ productoId: it.producto_id, cantidad: it.cantidad })),
    })) as KitPanel[],
    aliados: aliados.map((x) => ({ id: x.id as string, nombre: aliadoNombre.get(x.id as string) ?? (x.nombre as string), margenMinimoBps: soloSuyos ? null : (margenDe.get(x.id as string) ?? MARGEN_MINIMO_BPS) })),
  };
}

export type Movimiento = { id: string; at: string; cambio: number; existencias: number; motivo: string; quien: string; nota: string; pedidoId: string | null };

/** Últimos movimientos de inventario de un vino (más recientes primero). */
export async function getMovimientos(productoId: string, limite = 15): Promise<Movimiento[]> {
  const { data, error } = await supabaseAdmin()
    .from("inventario_movimientos")
    .select("id, created_at, cambio, existencias, motivo, usuario_nombre, nota, pedido_id")
    .eq("producto_id", productoId)
    .order("id", { ascending: false })
    .limit(limite);
  if (error) {
    console.error("admin/catalogo: no se pudo leer el historial de inventario", error.code);
    return [];
  }
  return (data ?? []).map((m) => ({
    id: String(m.id),
    at: m.created_at as string,
    cambio: Number(m.cambio),
    existencias: Number(m.existencias),
    motivo: m.motivo as string,
    quien: (m.usuario_nombre as string | null) ?? "",
    nota: (m.nota as string | null) ?? "",
    pedidoId: (m.pedido_id as string | null) ?? null,
  }));
}
