import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { Periodo } from "./metricas";
import { resumirVoz, type EventoVoz, type ResumenVoz } from "./voz-rules";

// Métricas de la voz de Rafa (Panel › La voz de Rafa), desde voz_eventos (16 dic 2026). Sin datos personales.

const MAX = 50000;
const TZ = "America/Mexico_City";
const diaFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const diaCorto = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short" });

export type MetricasVoz = ResumenVoz & {
  /** Fecha de la primera escucha medida (null si aún no hay) y si falta correr el SQL. */
  desde: string | null;
  sinTabla: boolean;
  /** Vinos con audio publicado (para mostrar también los que nadie ha escuchado). */
  conAudio: { slug: string; nombre: string }[];
  porDia: { dia: string; label: string; value: number }[];
};

function porDia(fechas: string[], p: Periodo, primero: string | null) {
  const counts = new Map<string, number>();
  for (const f of fechas) {
    const d = diaFmt.format(new Date(f));
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const hoy = Date.now();
  const dias = p === "todo" ? Math.min(90, Math.max(7, Math.ceil((hoy - Date.parse(primero ?? new Date(hoy).toISOString())) / 86400000) + 1)) : Number(p);
  const out = [];
  for (let i = dias - 1; i >= 0; i--) {
    const t = new Date(hoy - i * 86400000);
    const d = diaFmt.format(t);
    out.push({ dia: d, label: diaCorto.format(t).replace(/\./g, ""), value: counts.get(d) ?? 0 });
  }
  return out;
}

export async function getVozMetricas(p: Periodo): Promise<MetricasVoz> {
  const db = supabaseAdmin();
  const desde = p === "todo" ? null : new Date(Date.now() - Number(p) * 86400000).toISOString();
  let q = db.from("voz_eventos").select("escucha_id, oyente_id, producto_slug, tipo, origen, created_at").order("created_at").limit(MAX);
  if (desde) q = q.gte("created_at", desde);
  const [ev, prim, prods] = await Promise.all([
    q,
    db.from("voz_eventos").select("created_at").eq("tipo", "inicio").order("created_at").limit(1),
    db.from("productos").select("slug, nombre_oficial, audio_url, activo").order("nombre_oficial"),
  ]);
  const sinTabla = ev.error?.code === "42P01" || ev.error?.code === "PGRST205";
  if (ev.error && !sinTabla) {
    console.error("admin/voz: no se pudo leer voz_eventos", ev.error.code);
    throw new Error("No se pudieron leer las escuchas.");
  }
  if (prods.error) console.error("admin/voz: no se pudieron leer los vinos", prods.error.code);
  const productos = (prods.data ?? []) as { slug: string; nombre_oficial: string; audio_url?: string | null; activo: boolean }[];
  const nombres = new Map(productos.map((x) => [x.slug, x.nombre_oficial]));
  const r = resumirVoz((ev.data ?? []) as EventoVoz[], nombres);
  const primero = (prim.data?.[0] as { created_at: string } | undefined)?.created_at ?? null;
  return {
    ...r,
    desde: primero,
    sinTabla,
    conAudio: productos.filter((x) => x.activo && x.audio_url).map((x) => ({ slug: x.slug, nombre: x.nombre_oficial })),
    porDia: porDia(r.inicios, p, primero),
  };
}
