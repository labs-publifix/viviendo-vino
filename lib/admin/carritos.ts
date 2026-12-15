import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { Periodo } from "./metricas";

// Métricas de carrito (Panel › Carritos). Dos fuentes:
// - carrito_eventos (desde el 9 dic 2026): cada carrito con un identificador al azar del navegador, sin datos
//   personales. Momentos: se creó (primera botella), se vio el carrito y llegó al checkout. Botellas por carrito desde
//   el 15 dic 2026 (antes se guardaban kits: cuentan como kits × 6).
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
  botellasPromedio: number | null;
  /** Compras pagadas en el periodo: ticket promedio (con envío) y cuántas salieron con todo el envío gratis. */
  ticketPromedio: number | null;
  enviosGratis: { compras: number; pct: number };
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
  let qe = db.from("carrito_eventos").select("*").order("created_at").limit(MAX);
  let qp = db.from("pedidos").select("carrito_id, compra_id, pagado_at, created_at, total_centavos, envio_centavos, estado").eq("prueba", false).limit(MAX);
  if (desde) {
    qe = qe.gte("created_at", desde);
    qp = qp.gte("created_at", desde);
  }
  const [ev, ped, primero] = await Promise.all([qe, qp, db.from("carrito_eventos").select("created_at").eq("tipo", "creado").order("created_at").limit(1)]);
  const eventos = check(ev, "los carritos") as { carrito_id: string; tipo: string; kits: number | null; botellas?: number | null; created_at: string }[];
  const pedidos = check(ped, "los pedidos") as { carrito_id: string | null; compra_id: string; pagado_at: string | null; created_at: string; total_centavos: number; envio_centavos: number | null; estado: string }[];
  const inicio = (check(primero, "el primer carrito")[0] as { created_at: string } | undefined)?.created_at ?? null;

  // Embudo: los carritos creados en el periodo y hasta dónde llegó cada uno.
  const creados = eventos.filter((e) => e.tipo === "creado");
  const ids = new Set(creados.map((e) => e.carrito_id));
  const con = (tipo: string) => new Set(eventos.filter((e) => e.tipo === tipo && ids.has(e.carrito_id)).map((e) => e.carrito_id)).size;
  const apartados = new Set(pedidos.filter((x) => x.carrito_id && ids.has(x.carrito_id)).map((x) => x.carrito_id!));
  const pagados = new Set(pedidos.filter((x) => x.carrito_id && ids.has(x.carrito_id) && x.pagado_at).map((x) => x.carrito_id!));
  const botellasPor = new Map<string, number>();
  for (const e of eventos) {
    const b = e.botellas ?? (e.kits ? e.kits * 6 : 0);
    if (ids.has(e.carrito_id) && b) botellasPor.set(e.carrito_id, Math.max(botellasPor.get(e.carrito_id) ?? 0, b));
  }
  const botellas = [...botellasPor.values()];

  const n = ids.size;
  const vieron = con("carrito");
  const checkout = con("checkout");
  const embudo: Paso[] = [
    { key: "creado", label: "Crearon un carrito (agregaron su primera botella)", value: n },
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
  // Ticket y envío gratis: compras pagadas (sin canceladas), sumando sus pedidos (uno por aliado).
  const cobradas = new Map<string, { total: number; envio: number }>();
  for (const x of pedidos) {
    if (!x.pagado_at || x.estado === "cancelado") continue;
    const c = cobradas.get(x.compra_id) ?? { total: 0, envio: 0 };
    c.total += Number(x.total_centavos);
    c.envio += Number(x.envio_centavos ?? 0);
    cobradas.set(x.compra_id, c);
  }
  const tickets = [...cobradas.values()];
  const gratis = tickets.filter((t) => t.envio === 0).length;

  return {
    desde: inicio,
    creados: n,
    vieron,
    checkout,
    apartaron: apartados.size,
    pagaron: pagados.size,
    abandonados: Math.max(0, n - pagados.size),
    conversion: pct(pagados.size, n),
    botellasPromedio: botellas.length ? Math.round((10 * botellas.reduce((a, b) => a + b, 0)) / botellas.length) / 10 : null,
    ticketPromedio: tickets.length ? Math.round(tickets.reduce((a, t) => a + t.total, 0) / tickets.length) : null,
    enviosGratis: { compras: gratis, pct: pct(gratis, tickets.length) },
    embudo,
    porDia: porDia(creados.map((e) => e.created_at), p, inicio),
    pagos: { iniciados, pagados: pagadas, sinPagar: iniciados - pagadas, tasa: pct(pagadas, iniciados) },
  };
}
