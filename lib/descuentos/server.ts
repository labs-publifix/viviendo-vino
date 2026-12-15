import "server-only";
import type { CartInput } from "@/lib/cart/validate";
import type { Linea } from "@/lib/cart/lineas";
import { envioSeleccion } from "@/lib/envio/rules";
import { getDatosEnvio } from "@/lib/envio/repo";
import { leerApartado, previoValido } from "@/lib/inventario/apartado";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { codigoValido, descuentoCompra, normalizarCodigo, textoMotivo, type CodigoCompra, type MotivoCodigo, type ParteDescuento, type TipoCodigo } from "./rules";

// Códigos de descuento en la tienda: si hay campañas activas (para mostrar el campo) y la vista previa de un código
// con el carrito del cliente. La decisión final la toma la base al apartar (crear_pedido), con el código bloqueado.

export async function hayCodigosActivos(): Promise<boolean> {
  const { data, error } = await supabaseAdmin().rpc("tienda_hay_codigos");
  if (error) {
    // Base sin el SQL de descuentos: simplemente no hay campo.
    if (error.code !== "PGRST202" && error.code !== "42883") console.error("descuentos: no se pudo saber si hay códigos", error.code);
    return false;
  }
  return data === true;
}

/** total: lo que se cobraría (botellas − descuento + envío). envio: lo que paga el cliente de envío. */
export type Vista =
  | { ok: true; codigo: string; textoPublico: string; descuento: number; subtotal: number; envio: number; total: number; recortado: boolean }
  | { ok: false; error: string; motivo: MotivoCodigo };

type Fila = { id: string; codigo: string; tipo: TipoCodigo; valor: number; tope_centavos: number | null; min_kits: number | null; min_botellas?: number | null; min_subtotal_centavos?: number | null; texto_publico: string };

/**
 * Vista previa del descuento para este carrito (precios y envío de la base, sin caché). No aparta nada. `lineas`:
 * venta por botella (con envío por selección); si no, `kits`.
 */
export async function vistaCodigo(input: { codigo: string; kits: CartInput["kits"]; lineas?: Linea[] | null; email?: string | null; previo?: unknown }): Promise<Vista> {
  const no = (motivo: MotivoCodigo, regla?: Partial<CodigoCompra>): Vista => ({ ok: false, error: textoMotivo(motivo, regla), motivo });
  if (!codigoValido(input.codigo)) return no("no_existe");
  const db = supabaseAdmin();
  const texto = normalizarCodigo(input.codigo);
  let res = await db.from("codigos_descuento").select("id, codigo, tipo, valor, tope_centavos, min_kits, min_botellas, min_subtotal_centavos, texto_publico").eq("codigo", texto).maybeSingle();
  // Base sin el SQL de venta por botella: sin mínimos en botellas ni en pesos.
  if (res.error?.code === "42703") res = (await db.from("codigos_descuento").select("id, codigo, tipo, valor, tope_centavos, min_kits, texto_publico").eq("codigo", texto).maybeSingle()) as typeof res;
  const c = res.data as Fila | null;
  if (!c) return no("no_existe");
  const regla: CodigoCompra = { tipo: c.tipo, valor: c.valor, topeCentavos: c.tope_centavos, minKits: c.min_kits, minBotellas: c.min_botellas ?? null, minSubtotalCentavos: c.min_subtotal_centavos ?? null };
  const porBotella = !!input.lineas?.length;
  // Su propio apartado (mismo navegador) no cuenta contra los usos.
  const propio = previoValido(input.previo) ? await leerApartado(input.previo) : null;
  const email = input.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) ? input.email : null;
  const { data: motivo, error } = await db.rpc("_codigo_motivo", { p_codigo: c.id, p_excluir: propio?.id ?? null, p_email: email, p_kits: porBotella ? null : input.kits.length, p_vigencia: true });
  if (error) {
    console.error("descuentos: no se pudo revisar el código", error.code);
    throw new Error("No se pudo revisar el código.");
  }
  if (motivo) return no(motivo as MotivoCodigo, regla);

  const renglones = porBotella ? input.lineas! : input.kits.flatMap((k) => k.items);
  const slugs = [...new Set(renglones.map((i) => i.slug))];
  const { data: vinos } = await db.from("productos").select("slug, precio_centavos, precio_aliado_centavos, aliado_id").in("slug", slugs);
  const por = new Map((vinos ?? []).map((v) => [v.slug as string, v]));
  // Una parte por aliado (lo mismo que crearPedido); los kits no llevan envío.
  const partes = new Map<string, ParteDescuento>();
  for (const i of renglones) {
    const v = por.get(i.slug);
    if (!v || v.precio_aliado_centavos === null) return no("sin_margen");
    const p = partes.get(v.aliado_id) ?? { subtotal: 0, aliado: 0, botellas: 0, envioCliente: 0, envioAliado: 0 };
    p.subtotal += Number(v.precio_centavos) * i.quantity;
    p.aliado += Number(v.precio_aliado_centavos) * i.quantity;
    p.botellas += i.quantity;
    partes.set(v.aliado_id, p);
  }
  if (porBotella) {
    const datos = await getDatosEnvio([...partes.keys()]);
    for (const [aliadoId, p] of partes) {
      const e = envioSeleccion({ subtotalCentavos: p.subtotal, botellas: p.botellas }, datos.config, datos.tablaDe(aliadoId));
      if (!e.ok) return no("sin_margen");
      p.envioCliente = e.clienteCentavos;
      p.envioAliado = e.aliadoCentavos;
    }
  }
  const lista = [...partes.values()];
  const d = descuentoCompra(regla, lista, porBotella ? null : input.kits.length);
  if (!d.ok) return no(d.motivo, regla);
  const subtotal = lista.reduce((s, p) => s + p.subtotal, 0);
  const envio = lista.reduce((s, p) => s + p.envioCliente, 0);
  return { ok: true, codigo: c.codigo, textoPublico: c.texto_publico, descuento: d.descuento, subtotal, envio, total: subtotal - d.descuento + envio, recortado: d.recortado };
}
