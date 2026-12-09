import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { Periodo } from "./metricas";

// Métricas de carrito (Panel › Carritos). Dos fuentes:
// - carrito_eventos (desde el 9 dic 2026): cada carrito con un identificador al azar del navegador, sin datos
//   personales. Momentos: se creó (primer kit), se vio el carrito y llegó al checkout.
// - pedidos: "Continuar al pago" crea el pedido (pago pendiente) con su carrito; el pago aprobado le pone pagado_at.
// El embudo sigue a los carritos creados en el periodo. "Pagos iniciados" sale solo de los pedidos (sin los de
// prueba) y por eso tiene datos desde la apertura de la tienda.

const MAX = 50000;
const TZ = "America/Mexico_City";
const diaFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const diaCorto = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short" });

export type Paso = { key: string; label: string; value: number };
export type DiaCarritos = { dia: string; label: string; value: number };
export type MetricasCarrito = {
  /** Fecha del primer carrito medido (null si aún no hay). */
  desde: string | null;
  creados: number;
  vieron: number;
  checkout: number;
  apartaron: number;
  pagaron: number;
  abandonados: number;
  conversion: number;
  kitsPromedio: number | null;
  embudo: Paso[];
  porDia: DiaCarritos[];
  pagos: { iniciados: number; pagados: number; sinPagar: number; tasa: number };
};

const pct = (a: number, b: number) => (b > 0 ? Math.round((100 * a) / b) : 0);
const desdeDe = (p: Periodo) => (p === "todo" ? null : new Date(Date.now() - Number(p) * 86400000).toISOString());

function check<T>(r: { data: T[] | null; error: { code?: string } | null }, what: string): T[] {
  if (r.error) {
    console.error(`admin/carritos: no se pudo leer ${what}`, r.error.code);
    throw new Error(`No se pudo leer ${what}.`);
  }
  return r.data ?? [];
}

/** Serie diaria (hora de CDMX) con ceros en los días sin carritos. */
function porDia(fechas: string[], p: Periodo, primero: string | null): DiaCarritos[] {
  const counts = new Map<string, number>();
  for (const f of fechas) {
    const d = diaFmt.format(new Date(f));
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const hoy = Date.now();
  const dias = p === "todo" ? Math.min(90, Math.max(7, Math.ceil((hoy - Date.parse(primero ?? new Date(hoy).toISOString())) / 86400000) + 1)) : Number(p);
  const out: DiaCarritos[] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const t = new Date(hoy - i * 86400000);
    const d = diaFmt.format(t);
    out.push({ dia: d, label: diaCorto.format(t).replace(/\./g, ""), value: counts.get(d) ?? 0 });
  }
  return out;
}

export async function getCarritoMetricas(p: Periodo): Promise<MetricasCarrito> {
  const db = supabaseAdmin();
  const desde = desdeDe(p);
  let qe = db.from("carrito_eventos").select("carrito_id, tipo, kits, created_at").order("created_at").limit(MAX);
  let qp = db.from("pedidos").select("carrito_id, compra_id, pagado_at, created_at").eq("prueba", false).limit(MAX);
  if (desde) {
    qe = qe.gte("created_at", desde);
    qp = qp.gte("created_at", desde);
  }
  const [ev, ped, primero] = await Promise.all([qe, qp, db.from("carrito_eventos").select("created_at").eq("tipo", "creado").order("created_at").limit(1)]);
  const eventos = check(ev, "los carritos") as { carrito_id: string; tipo: string; kits: number | null; created_at: string }[];
  const pedidos = check(ped, "los pedidos") as { carrito_id: string | null; compra_id: string; pagado_at: string | null; created_at: string }[];
  const inicio = (check(primero, "el primer carrito")[0] as { created_at: string } | undefined)?.created_at ?? null;

  // Embudo: los carritos creados en el periodo y hasta dónde llegó cada uno.
  const creados = eventos.filter((e) => e.tipo === "creado");
  const ids = new Set(creados.map((e) => e.carrito_id));
  const con = (tipo: string) => new Set(eventos.filter((e) => e.tipo === tipo && ids.has(e.carrito_id)).map((e) => e.carrito_id)).size;
  const apartados = new Set(pedidos.filter((x) => x.carrito_id && ids.has(x.carrito_id)).map((x) => x.carrito_id!));
  const pagados = new Set(pedidos.filter((x) => x.carrito_id && ids.has(x.carrito_id) && x.pagado_at).map((x) => x.carrito_id!));
  const kitsPor = new Map<string, number>();
  for (const e of eventos) if (ids.has(e.carrito_id) && e.kits) kitsPor.set(e.carrito_id, Math.max(kitsPor.get(e.carrito_id) ?? 0, e.kits));
  const kits = [...kitsPor.values()];

  const n = ids.size;
  const vieron = con("carrito");
  const checkout = con("checkout");
  const embudo: Paso[] = [
    { key: "creado", label: "Crearon un carrito (agregaron su primer kit)", value: n },
    { key: "carrito", label: "Abrieron el carrito", value: vieron },
    { key: "checkout", label: "Llegaron al checkout", value: checkout },
    { key: "apartado", label: "Le dieron “Continuar al pago”", value: apartados.size },
    { key: "pagado", label: "Pagaron", value: pagados.size },
  ];

  // Pagos iniciados (todos los pedidos de la tienda, también los de antes de medir carritos), por compra.
  const compras = new Map<string, boolean>();
  for (const x of pedidos) compras.set(x.compra_id, (compras.get(x.compra_id) ?? false) || Boolean(x.pagado_at));
  const iniciados = compras.size;
  const pagadas = [...compras.values()].filter(Boolean).length;

  return {
    desde: inicio,
    creados: n,
    vieron,
    checkout,
    apartaron: apartados.size,
    pagaron: pagados.size,
    abandonados: Math.max(0, n - pagados.size),
    conversion: pct(pagados.size, n),
    kitsPromedio: kits.length ? Math.round((10 * kits.reduce((a, b) => a + b, 0)) / kits.length) / 10 : null,
    embudo,
    porDia: porDia(creados.map((e) => e.created_at), p, inicio),
    pagos: { iniciados, pagados: pagadas, sinPagar: iniciados - pagadas, tasa: pct(pagadas, iniciados) },
  };
}
