import "server-only";
import { audioDeFila } from "@/lib/audio/rules";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { kitSavingsCents } from "@/lib/money";
import { SELECCION_SIN_ALIAS } from "./selection";
import { CATEGORIES, type Category, type Wine } from "./types";

// Lectura pública del catálogo desde Supabase con la llave publicable (RLS: solo lo activo).
// Se cachea por minutos: un cambio de precio o stock en la base se ve sin publicar código (C-01).
// Las tablas se leen por separado y se unen aquí, pidiendo solo columnas públicas.

/**
 * Una selección es un aliado presentado con su alias (aliados.nombre_publico): el nombre real nunca sale de la base
 * hacia la tienda. Un kit lleva vinos de una sola selección, mezclados como se quiera.
 */
export type SelectionInfo = {
  id: string;
  name: string;
  description: string;
  wineCount: number;
  kitMinCents: number;
  kitMaxCents: number;
};
export type CategoryInfo = { slug: Category; name: string; intro: string; wineCount: number; minPriceCents: number };
export type PresetKit = {
  slug: string;
  name: string;
  description: string;
  selection: string;
  items: { slug: string; name: string; quantity: number; priceCents: number; compareAtCents: number | null }[];
  totalCents: number;
  /** Ahorro por las botellas con precio antes (0 si ninguna tiene). */
  savingsCents: number;
  /** Foto subida desde el panel; null = la de siempre (KIT_IMAGES). */
  imageUrl: string | null;
};
export type Catalog = { wines: Wine[]; selections: SelectionInfo[]; categories: CategoryInfo[]; kits: PresetKit[]; kitSize: number };

const KIT_SIZE = 6; // solo para precios de referencia por selección; un kit prearmado puede llevar otras cantidades
const PRODUCT_COLUMNS =
  "id, aliado_id, slug, nombre_oficial, productor, categoria_slug, tipo, uva, region, denominacion, anada, volumen_ml, precio_centavos, premio, descripcion, imagen_url, disponible, orden";
// Columna nueva (migración 20261030000000_precio_antes.sql). Si la base aún no la tiene, se lee sin ella y la
// tienda se ve como antes (sin precio tachado).
const PRODUCT_COLUMNS_CON_PRECIO_ANTES = `${PRODUCT_COLUMNS}, precio_antes_centavos`;
// Destacado en la portada (migración 20261218000000_destacados.sql). Sin ella, ningún vino está marcado y la portada
// elige sola.
const PRODUCT_COLUMNS_CON_DESTACADO = `${PRODUCT_COLUMNS_CON_PRECIO_ANTES}, destacado`;
// La voz de Rafa (migración 20261219000000_voz_de_rafa.sql). Sin ella, ningún vino tiene audio.
const PRODUCT_COLUMNS_CON_AUDIO = `${PRODUCT_COLUMNS_CON_DESTACADO}, audio_url, audio_segundos, audio_picos, audio_texto`;
// Calificación (migración 20261224000000_kits_y_calificacion.sql). Sin ella, ningún vino muestra puntos.
const PRODUCT_COLUMNS_COMPLETAS = `${PRODUCT_COLUMNS_CON_AUDIO}, puntuacion, puntuacion_fuente`;

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error || !res.data) throw new Error(`Catálogo: no se pudo leer ${what}: ${res.error?.message ?? "sin datos"}`);
  return res.data;
}

function calificacionDe(p: { puntuacion?: number | null; puntuacion_fuente?: string | null }): Wine["rating"] {
  return p.puntuacion ? { points: p.puntuacion, source: p.puntuacion_fuente?.trim() || null } : null;
}

/** Precio del kit de 6 más barato que se puede armar hoy (null si el catálogo está vacío). */
export function kitMinimo(catalog: Pick<Catalog, "selections">): number | null {
  const precios = catalog.selections.map((g) => g.kitMinCents).filter((c) => c > 0);
  return precios.length ? Math.min(...precios) : null;
}

/**
 * Botellas disponibles por vino, directo de la base (sin caché): existencias menos lo apartado en pagos en curso.
 * null si la base aún no tiene el SQL del inventario (la tienda sigue con el disponible/agotado de siempre).
 */
export async function getDisponibles(db = client()): Promise<Map<string, number> | null> {
  const { data, error } = await db.rpc("tienda_disponibles");
  if (error || !Array.isArray(data)) {
    if (error && error.code !== "PGRST202" && error.code !== "42883") console.error("catálogo: no se pudieron leer las existencias", error.code);
    return null;
  }
  return new Map((data as { producto_id: string; disponibles: number }[]).map((r) => [r.producto_id, Number(r.disponibles)]));
}

export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");

  const db = client();
  const [productos, aliados, categorias, kits, items, disponibles] = await Promise.all([
    db
      .from("productos")
      .select(PRODUCT_COLUMNS_COMPLETAS)
      .order("orden")
      // 42703: falta la columna; 42501: falta el permiso de lectura de la columna (grant del mismo SQL).
      .then((r) => (r.error?.code === "42703" || r.error?.code === "42501" ? db.from("productos").select(PRODUCT_COLUMNS_CON_AUDIO).order("orden") : r))
      .then((r) => (r.error?.code === "42703" || r.error?.code === "42501" ? db.from("productos").select(PRODUCT_COLUMNS_CON_DESTACADO).order("orden") : r))
      .then((r) => (r.error?.code === "42703" || r.error?.code === "42501" ? db.from("productos").select(PRODUCT_COLUMNS_CON_PRECIO_ANTES).order("orden") : r))
      .then((r) => (r.error?.code === "42703" ? db.from("productos").select(PRODUCT_COLUMNS).order("orden") : r)),
    // Alias y presentación (migración 20261201000000_kit_por_aliado.sql). Sin esa migración, solo el id.
    db
      .from("aliados")
      .select("id, nombre_publico, descripcion_publica, orden")
      .order("orden")
      .then((r) => (r.error?.code === "42703" || r.error?.code === "42501" ? db.from("aliados").select("id") : r)),
    db.from("categorias").select("slug, nombre, intro, orden").order("orden"),
    db
      .from("kits_prearmados")
      .select("id, slug, nombre, descripcion, orden, imagen_url")
      .order("orden")
      .then((r) => (r.error?.code === "42703" ? db.from("kits_prearmados").select("id, slug, nombre, descripcion, orden").order("orden") : r)),
    db.from("kits_prearmados_items").select("kit_id, producto_id, cantidad"),
    getDisponibles(db),
  ]);

  // RLS: solo aliados activos. Un vino de un aliado en pausa no se muestra.
  const aliadoRows = must(aliados, "aliados") as { id: string; nombre_publico?: string | null; descripcion_publica?: string | null }[];
  const aliadoIds = new Set(aliadoRows.map((a) => a.id));
  const aliasDe = new Map(aliadoRows.map((a) => [a.id, a.nombre_publico?.trim() || SELECCION_SIN_ALIAS]));

  const productRows = must(productos, "productos");
  const wines: Wine[] = productRows
    .filter((p) => aliadoIds.has(p.aliado_id as string))
    .map((p) => ({
      id: p.id as string,
      slug: p.slug as string,
      name: p.nombre_oficial as string,
      producer: p.productor as string,
      category: p.categoria_slug as Category,
      selection: p.aliado_id as string,
      selectionName: aliasDe.get(p.aliado_id as string) ?? SELECCION_SIN_ALIAS,
      type: p.tipo as Wine["type"],
      grape: (p.uva as string | null) ?? null,
      region: (p.region as string | null) ?? null,
      appellation: (p.denominacion as string | null) ?? null,
      vintage: (p.anada as number | null) ?? null,
      volumeMl: p.volumen_ml as number,
      priceCents: p.precio_centavos as number,
      compareAtCents: ((p as { precio_antes_centavos?: number | null }).precio_antes_centavos ?? null) || null,
      award: (p.premio as string | null) ?? null,
      rating: calificacionDe(p as { puntuacion?: number | null; puntuacion_fuente?: string | null }),
      description: p.descripcion as string,
      imageUrl: (p.imagen_url as string | null) ?? null,
      // Con inventario: agotado cuando no quedan botellas para vender; sin él, el interruptor de siempre.
      available: disponibles ? (disponibles.get(p.id as string) ?? 0) > 0 : (p.disponible as boolean),
      stock: disponibles ? (disponibles.get(p.id as string) ?? 0) : null,
      featured: (p as { destacado?: boolean | null }).destacado === true,
      audio: audioDeFila(p as Parameters<typeof audioDeFila>[0]),
    }));

  const selections: SelectionInfo[] = aliadoRows
    .map((a) => {
      const prices = wines.filter((w) => w.selection === a.id).map((w) => w.priceCents);
      return {
        id: a.id,
        name: a.nombre_publico?.trim() || SELECCION_SIN_ALIAS,
        description: a.descripcion_publica?.trim() ?? "",
        wineCount: prices.length,
        kitMinCents: prices.length ? Math.min(...prices) * KIT_SIZE : 0,
        kitMaxCents: prices.length ? Math.max(...prices) * KIT_SIZE : 0,
      };
    })
    .filter((s) => s.wineCount > 0);

  const categories: CategoryInfo[] = must(categorias, "categorías")
    .filter((c) => (CATEGORIES as readonly string[]).includes(c.slug as string))
    .map((c) => {
      const prices = wines.filter((w) => w.category === c.slug).map((w) => w.priceCents);
      return {
        slug: c.slug as Category,
        name: c.nombre as string,
        intro: (c.intro as string | null) ?? "",
        wineCount: prices.length,
        minPriceCents: prices.length ? Math.min(...prices) : 0,
      };
    });

  const wineById = new Map(wines.map((w) => [w.id, w]));
  const wineBySlug = new Map(wines.map((w) => [w.slug, w]));
  const itemRows = must(items, "kits");
  const presetKits = must(kits, "kits")
    .map((k) => {
      const renglones = itemRows.filter((i) => i.kit_id === k.id);
      const lines = renglones
        .map((i) => ({ wine: wineById.get(i.producto_id as string), quantity: i.cantidad as number }))
        .filter((l): l is { wine: Wine; quantity: number } => Boolean(l.wine));
      return {
        completo: lines.length > 0 && lines.length === renglones.length,
        slug: k.slug as string,
        name: k.nombre as string,
        description: (k.descripcion as string | null) ?? "",
        selection: lines[0]?.wine.selection,
        items: lines.map((l) => ({ slug: l.wine.slug, name: l.wine.name, quantity: l.quantity, priceCents: l.wine.priceCents, compareAtCents: l.wine.compareAtCents ?? null })),
        totalCents: lines.reduce((s, l) => s + l.quantity * l.wine.priceCents, 0),
        savingsCents: kitSavingsCents(lines.map((l) => ({ quantity: l.quantity, priceCents: l.wine.priceCents, compareAtCents: l.wine.compareAtCents }))),
        imageUrl: ((k as { imagen_url?: string | null }).imagen_url as string | null | undefined) ?? null,
      };
    })
    // Un kit con alguna etiqueta oculta queda incompleto y no se muestra; tampoco uno que mezcle aliados.
    .flatMap(({ completo, selection, ...k }): PresetKit[] =>
      completo && selection && k.items.every((i) => wineBySlug.get(i.slug)?.selection === selection) ? [{ ...k, selection }] : [],
    );

  return { wines, selections, categories, kits: presetKits, kitSize: KIT_SIZE };
}

export async function getWine(slug: string) {
  const catalog = await getCatalog();
  const wine = catalog.wines.find((w) => w.slug === slug) ?? null;
  return { catalog, wine };
}
