import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { crearPedido, datosCliente, leerCambios, unirFolios, type CambioInventario } from "@/lib/admin/pedidos";
import type { CartInput } from "@/lib/cart/validate";
import type { Linea } from "@/lib/cart/lineas";
import type { CheckoutInput } from "@/lib/checkout/schema";
import { normalizarCodigo, textoMotivo, type MotivoCodigo } from "@/lib/descuentos/rules";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { APARTADO_MINUTOS, huellaCarrito, leerFaltantes, MAX_RENOVACIONES, type Faltante } from "./rules";

// Apartado de botellas al iniciar el pago (checkout). La compra nace "Pago pendiente" (un pedido por aliado, todos
// con el mismo compra_id) y sus botellas quedan apartadas 30 minutos. El navegador guarda solo el id de la compra y una llave al azar; la base guarda la huella
// (sha-256) de esa llave, así nadie más puede renovar, soltar ni pagar ese apartado.
// - Mismo carrito y apartado vigente: se actualizan los datos del cliente y el tiempo sigue corriendo.
// - Mismo carrito y apartado vencido: se renueva (hasta 3 veces seguidas) si las botellas siguen libres.
// - Carrito distinto (o con otro código de descuento): se suelta el apartado anterior y se aparta de nuevo.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{32}$/;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const nuevoToken = () => randomBytes(24).toString("base64url");

export type Previo = { id: string; token: string };
export type Apartado = {
  id: string;
  /** Solo cuando el apartado es nuevo: el navegador lo guarda para renovarlo o pagar. */
  token?: string;
  folio: string;
  /** null cuando ya no se aparta (llegó al límite de renovaciones). */
  expiraAt: string | null;
  renovaciones: number;
  maxRenovaciones: number;
  limite: boolean;
  /** Código aplicado (o null), descuento y total a pagar, ya calculados por el servidor. */
  codigo: string | null;
  descuento: number;
  total: number;
};
export type ApartarResultado = { ok: true; apartado: Apartado } | { ok: false; error: string; faltantes?: Faltante[]; codigo?: MotivoCodigo };

export const previoValido = (x: unknown): x is Previo =>
  !!x && typeof x === "object" && UUID.test(String((x as Previo).id)) && TOKEN.test(String((x as Previo).token));

type PedidoFila = { id: string; folio: string; estado: string; reserva_token_hash: string | null; reserva_expira_at: string | null; reserva_renovaciones: number; total_centavos: number; descuento_centavos: number; codigo: string | null; prueba: boolean; cliente_email: string };
/** Una compra: sus pedidos (uno por aliado) y sus datos sumados. id = compra_id. */
type Fila = PedidoFila & { pedidos: PedidoFila[] };

const PAGADOS = ["pagado", "preparando", "enviado", "entregado"];

/** Estado de la compra: pendiente si algún pedido lo está; pagada si alguno se pagó; si no, el del primero. */
export function estadoCompra(estados: string[]): string {
  if (estados.includes("pendiente_pago")) return "pendiente_pago";
  if (estados.some((e) => PAGADOS.includes(e))) return "pagado";
  return estados[0] ?? "";
}

/** Los pedidos de una compra (por folio) y sus datos sumados. Sin llave: para el webhook y el cobro. */
export async function leerCompra(compraId: string): Promise<Fila | null> {
  if (!UUID.test(compraId)) return null;
  const { data } = await supabaseAdmin()
    .from("pedidos")
    .select("id, folio, estado, reserva_token_hash, reserva_expira_at, reserva_renovaciones, total_centavos, descuento_centavos, codigo, prueba, cliente_email, created_at")
    .eq("compra_id", compraId)
    .order("created_at")
    .order("folio");
  const pedidos = (data ?? []) as PedidoFila[];
  if (!pedidos.length) return null;
  const pendientes = pedidos.filter((x) => x.estado === "pendiente_pago");
  const expiras = (pendientes.length ? pendientes : pedidos).map((x) => x.reserva_expira_at);
  return {
    ...pedidos[0],
    id: compraId,
    folio: unirFolios(pedidos.map((x) => x.folio)),
    estado: estadoCompra(pedidos.map((x) => x.estado)),
    // Vence cuando vence el primero: sin todas sus botellas, la compra no se puede pagar.
    reserva_expira_at: expiras.some((x) => !x) ? null : (expiras as string[]).sort()[0],
    reserva_renovaciones: Math.max(...pedidos.map((x) => x.reserva_renovaciones)),
    total_centavos: pedidos.reduce((t, x) => t + Number(x.total_centavos), 0),
    descuento_centavos: pedidos.reduce((t, x) => t + Number(x.descuento_centavos ?? 0), 0),
    prueba: pedidos.some((x) => x.prueba),
    pedidos,
  };
}

/** La compra del apartado, solo si la llave coincide con la de todos sus pedidos. */
export async function leerApartado(previo: Previo): Promise<Fila | null> {
  if (!previoValido(previo)) return null;
  const c = await leerCompra(previo.id);
  const hash = hashToken(previo.token);
  return c && c.pedidos.every((x) => x.reserva_token_hash === hash) ? c : null;
}

/** `plano`: venta por botella; todas las botellas de la compra cuentan como un solo carrito. */
async function huellaPedido(c: Fila, plano = false): Promise<string> {
  const db = supabaseAdmin();
  const { data: kits } = await db.from("pedido_kits").select("id, posicion").in("pedido_id", c.pedidos.map((x) => x.id)).order("posicion");
  if (!kits?.length) return "";
  const { data: items } = await db.from("pedido_items").select("kit_id, slug, cantidad").in("kit_id", kits.map((k) => k.id));
  const de = (ids: string[]) => (items ?? []).filter((i) => ids.includes(i.kit_id as string)).map((i) => ({ slug: i.slug as string, quantity: Number(i.cantidad) }));
  if (plano) return huellaCarrito([{ items: de(kits.map((k) => k.id)) }]);
  return huellaCarrito(kits.map((k) => ({ items: de([k.id]) })));
}

const info = (p: Fila, extra: Partial<Apartado> = {}): Apartado => ({
  id: p.id,
  folio: p.folio,
  expiraAt: p.reserva_expira_at,
  renovaciones: p.reserva_renovaciones,
  maxRenovaciones: MAX_RENOVACIONES,
  limite: false,
  codigo: p.codigo ?? null,
  descuento: Number(p.descuento_centavos ?? 0),
  total: Number(p.total_centavos),
  ...extra,
});

export async function apartar(input: { customer: CheckoutInput; kits: CartInput["kits"]; lineas?: Linea[] | null; previo: Previo | null; codigo?: string | null }): Promise<ApartarResultado> {
  const db = supabaseAdmin();
  const plano = !!input.lineas?.length;
  const huella = plano ? huellaCarrito([{ items: input.lineas! }]) : huellaCarrito(input.kits);
  const codigo = input.codigo ? normalizarCodigo(input.codigo) : null;
  const p = input.previo ? await leerApartado(input.previo) : null;
  if (p && p.estado === "pendiente_pago") {
    if (p.pedidos.every((x) => x.estado === "pendiente_pago") && (await huellaPedido(p, plano)) === huella && (p.codigo ?? null) === codigo) {
      // Mismo carrito: los datos del cliente pueden haber cambiado (dirección, teléfono).
      await db.from("pedidos").update({ ...datosCliente(input.customer), updated_at: new Date().toISOString() }).eq("compra_id", p.id);
      if (p.reserva_expira_at && Date.parse(p.reserva_expira_at) > Date.now()) return { ok: true, apartado: info(p) };
      // Se renueva cada pedido de la compra; si uno falla, la compra no se puede pagar así.
      const expiras: string[] = [];
      const vueltas: number[] = [];
      let error: { message: string; code?: string; details?: string } | null = null;
      for (const x of p.pedidos) {
        const res = await db.rpc("renovar_apartado", { p_pedido: x.id, p_token_hash: x.reserva_token_hash, p_minutos: APARTADO_MINUTOS, p_max: MAX_RENOVACIONES });
        if (res.error || !Array.isArray(res.data) || !res.data[0]) {
          error = res.error ?? { message: "apartado_invalido" };
          break;
        }
        expiras.push(String(res.data[0].reserva_expira_at));
        vueltas.push(Number(res.data[0].renovaciones));
      }
      if (!error && expiras.length) return { ok: true, apartado: info(p, { expiraAt: expiras.sort()[0], renovaciones: Math.max(...vueltas) }) };
      if (error?.message === "sin_existencias") return { ok: false, error: "Ya no hay suficientes botellas de un vino de tu carrito.", faltantes: leerFaltantes(error.details) };
      if (error?.message === "limite_renovaciones") return { ok: true, apartado: info(p, { expiraAt: null, limite: true }) };
      if (error?.message === "codigo_invalido") {
        const motivo = String(error.details ?? "no_existe") as MotivoCodigo;
        return { ok: false, error: `${textoMotivo(motivo)} Quítalo para continuar.`, codigo: motivo };
      }
      if (error && error.message !== "apartado_invalido") {
        console.error("checkout: no se pudo renovar el apartado", error.code);
        return { ok: false, error: "No pudimos apartar tus botellas. Intenta de nuevo." };
      }
      // No se pudo renovar (otro pedido de la compra ya no es válido): se suelta lo que quedó y se aparta de nuevo.
      for (const x of p.pedidos) await db.rpc("liberar_apartado", { p_pedido: x.id, p_token_hash: x.reserva_token_hash });
    } else {
      for (const x of p.pedidos) if (x.estado === "pendiente_pago") await db.rpc("liberar_apartado", { p_pedido: x.id, p_token_hash: x.reserva_token_hash });
    }
  }
  const token = nuevoToken();
  const r = await crearPedido({ customer: input.customer, kits: plano ? [] : input.kits, lineas: plano ? input.lineas : null, estado: "pendiente_pago", prueba: false, origen: "tienda", reserva: { minutos: APARTADO_MINUTOS, tokenHash: hashToken(token) }, codigo });
  if (!r.ok) return r;
  return {
    ok: true,
    apartado: { id: r.id, token, folio: r.folio, expiraAt: r.expiraAt, renovaciones: 0, maxRenovaciones: MAX_RENOVACIONES, limite: false, codigo: r.codigo, descuento: r.descuento, total: r.total },
  };
}

/** Botellas por vino que este apartado tiene vigentes (vacío si no es válido o ya venció). */
export async function botellasApartadas(previo: unknown): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!previoValido(previo)) return out;
  const p = await leerApartado(previo);
  if (!p || p.estado !== "pendiente_pago" || !p.reserva_expira_at || Date.parse(p.reserva_expira_at) <= Date.now()) return out;
  const db = supabaseAdmin();
  const { data: kits } = await db.from("pedido_kits").select("id").in("pedido_id", p.pedidos.map((x) => x.id));
  if (!kits?.length) return out;
  const { data: items } = await db.from("pedido_items").select("slug, cantidad").in("kit_id", kits.map((k) => k.id));
  for (const i of items ?? []) out.set(i.slug as string, (out.get(i.slug as string) ?? 0) + Number(i.cantidad));
  return out;
}

export type EstadoApartado = { estado: string; folio: string; expiraAt: string | null; renovaciones: number; maxRenovaciones: number };
export async function estadoApartado(previo: Previo): Promise<EstadoApartado | null> {
  const p = await leerApartado(previo);
  return p ? { estado: p.estado, folio: p.folio, expiraAt: p.reserva_expira_at, renovaciones: p.reserva_renovaciones, maxRenovaciones: MAX_RENOVACIONES } : null;
}

export type PagoResultado =
  /** id: la compra. */
  | { ok: true; folio: string; id: string; email: string; cambios: CambioInventario[]; yaPagado: boolean }
  | { ok: false; error: string; faltantes?: Faltante[] };

/**
 * Pago aprobado de un apartado: descuenta las botellas (aunque el apartado haya vencido, si siguen libres) y pasa
 * el pedido a "Por preparar". Hoy solo lo usa el pago de prueba de dev; Mercado Pago llamará lo mismo.
 */
export async function pagarApartado(previo: Previo, pago: { proveedor: "prueba" | "mercadopago"; referencia?: string; prueba: boolean; detalle: string }): Promise<PagoResultado> {
  const p = await leerApartado(previo);
  if (!p) return { ok: false, error: "No encontramos tu pedido. Vuelve a intentarlo desde el carrito." };
  if (p.estado === "pagado") return { ok: true, folio: p.folio, id: p.id, email: p.cliente_email, cambios: [], yaPagado: true };
  if (p.estado !== "pendiente_pago") return { ok: false, error: "Este pedido ya no se puede pagar. Vuelve a intentarlo desde el carrito." };
  const { data, error } = await supabaseAdmin().rpc("confirmar_compra", {
    p_compra: p.id,
    p_pago: { proveedor: pago.proveedor, referencia: pago.referencia ?? null, prueba: pago.prueba },
    p_evento: { detalle: pago.detalle },
  });
  if (error?.message === "sin_existencias") return { ok: false, error: "Ya no hay suficientes botellas de un vino de tu carrito.", faltantes: leerFaltantes(error.details) };
  if (error) {
    console.error("checkout: no se pudo confirmar el pago", error.code);
    return { ok: false, error: "No pudimos confirmar tu pago. Intenta de nuevo." };
  }
  return { ok: true, folio: p.folio, id: p.id, email: p.cliente_email, cambios: leerCambios(data), yaPagado: false };
}
