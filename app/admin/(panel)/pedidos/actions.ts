"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { audit } from "@/lib/admin/audit";
import { siteOrigin } from "@/lib/admin/invite";
import { enviarCorreosCompra, enviarCorreosPedido, reenviarCorreoCliente } from "@/lib/admin/pedido-correos";
import { crearPedido, leerCambios } from "@/lib/admin/pedidos";
import { mpConfigurado } from "@/lib/mercadopago/client";
import { ordenAprobada, reembolsarOrden } from "@/lib/mercadopago/cobro";
import { avisarUmbrales } from "@/lib/inventario/avisos";
import { leerFaltantes, textoFaltante } from "@/lib/inventario/rules";
import { clientePrueba, kitsPrueba } from "@/lib/admin/pedidos-prueba";
import { ACCIONES, accionesPara, destino, ESTADO_LABEL, PASO_CORREO, puedeReenviar, puedeVerPedido, validarAccion, validarNota, type AccionPedido, type EstadoPedido } from "@/lib/admin/pedidos-rules";
import { CORREO_LABEL, type TipoCorreo } from "@/lib/email/tipos";
import { requireAdmin } from "@/lib/admin/session";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Pedidos. Cada acción vuelve a revisar en el servidor quién la pide, si el pedido es suyo y si el estado
// actual la permite (accionesPara); el cambio solo se aplica si el pedido sigue en el estado que se leyó, así
// dos personas no pueden moverlo a la vez. Todo queda en el historial del pedido y en la auditoría.

export type PedidoState = { ok?: boolean; message?: string; error?: string; errors?: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAVE_ERROR = "No se pudo guardar. Intenta otra vez.";

/** Pedidos de prueba: solo fuera de producción y solo un admin. */
export async function crearPedidoPrueba(): Promise<PedidoState> {
  const user = await requireAdmin(["admin"]);
  if (process.env.VERCEL_ENV === "production") return { error: "Los pedidos de prueba solo existen en dev." };
  const kits = await kitsPrueba();
  if (!kits) return { error: "No hay existencias suficientes para un pedido de prueba." };
  const r = await crearPedido({ customer: clientePrueba(), kits, estado: "pagado", prueba: true, origen: "prueba", por: user });
  if (!r.ok) return { error: r.faltantes?.length ? `No alcanzan las existencias: ${r.faltantes.map(textoFaltante).join(" ")}` : r.error };
  const pedidoId = r.pedidos[0].id;
  await audit(user, "crear", "pedidos", pedidoId, null, { folio: r.folio, prueba: true });
  updateTag("catalogo");
  const origen = await siteOrigin();
  after(async () => {
    await enviarCorreosCompra(r.id, "pagado", origen);
    await avisarUmbrales(r.cambios, origen);
  });
  redirect(`/admin/pedidos/${pedidoId}?aviso=creado`);
}

async function leer(id: string) {
  const { data } = await supabaseAdmin().from("pedidos").select("id, folio, estado, prueba, aliado_id, paqueteria, guia").eq("id", id).maybeSingle();
  return data;
}

export async function moverPedido(_prev: PedidoState, form: FormData): Promise<PedidoState> {
  const user = await requireAdmin(["admin", "atencion", "aliado"]);
  const id = String(form.get("id") ?? "");
  const accion = String(form.get("accion") ?? "") as AccionPedido;
  if (!UUID.test(id) || !ACCIONES.includes(accion)) return { error: SAVE_ERROR };
  const p = await leer(id);
  if (!p || !puedeVerPedido(user, { aliadoId: p.aliado_id })) return { error: "No puedes cambiar ese pedido." };
  const estado = p.estado as EstadoPedido;
  if (!accionesPara(estado, user.rol, p.prueba).includes(accion)) return { error: `El pedido ya está “${ESTADO_LABEL[estado]}”. Recarga la página.` };
  const v = validarAccion(accion, { paqueteria: String(form.get("paqueteria") ?? ""), guia: String(form.get("guia") ?? ""), motivo: String(form.get("motivo") ?? "") });
  if (!v.ok) return { errors: v.errors };

  const nuevo = destino(accion);
  const ahora = new Date().toISOString();
  const cambios: Record<string, unknown> = { estado: nuevo, updated_at: ahora };
  if (nuevo === "pagado") cambios.pagado_at = ahora;
  if (nuevo === "enviado") Object.assign(cambios, { enviado_at: ahora, paqueteria: v.data.paqueteria, guia: v.data.guia });
  if (nuevo === "entregado") cambios.entregado_at = ahora;
  if (nuevo === "cancelado") Object.assign(cambios, { cancelado_at: ahora, motivo_cancelacion: v.data.motivo });

  const db = supabaseAdmin();
  const detalle = nuevo === "enviado" ? `${v.data.paqueteria} · guía ${v.data.guia}` : nuevo === "cancelado" ? v.data.motivo : null;
  const origen = await siteOrigin();
  if (nuevo === "pagado") {
    // Pago de prueba: la base descuenta las botellas y registra el pago en una sola operación.
    const { data, error } = await db.rpc("confirmar_pago", { p_pedido: id, p_pago: { proveedor: "prueba", prueba: true }, p_evento: { usuario_id: user.id, usuario_nombre: user.nombre } });
    if (error?.message === "sin_existencias") return { error: `No alcanzan las existencias: ${leerFaltantes(error.details).map(textoFaltante).join(" ")}` };
    if (error?.message === "estado_invalido") return { error: "Alguien más acaba de cambiar este pedido. Recarga la página." };
    if (error) return { error: SAVE_ERROR };
    const vendidos = leerCambios(data);
    after(() => avisarUmbrales(vendidos, origen));
  } else {
    // Cancelar un pedido pagado con Mercado Pago: primero se devuelve el dinero; si Mercado Pago no lo acepta, el
    // pedido no se cancela (así nunca queda cancelado con el cobro hecho).
    if (nuevo === "cancelado") {
      const orden = await ordenAprobada(id);
      if (orden) {
        if (!mpConfigurado() || !(await reembolsarOrden(id, orden.orderId, orden.monto, `Pedido cancelado: ${v.data.motivo}`))) {
          return { error: "Mercado Pago no aceptó el reembolso, así que el pedido no se canceló. Intenta de nuevo en un momento o revisa el pago en Mercado Pago." };
        }
      }
    }
    // Solo si sigue en el estado que se leyó (nadie lo movió mientras tanto).
    const { data: hecho, error } = await db.from("pedidos").update(cambios).eq("id", id).eq("estado", estado).select("id");
    if (error) return { error: SAVE_ERROR };
    if (!hecho?.length) return { error: "Alguien más acaba de cambiar este pedido. Recarga la página." };
    await db.from("pedido_eventos").insert({ pedido_id: id, tipo: "estado", estado: nuevo, detalle, usuario_id: user.id, usuario_nombre: user.nombre });
    // Cada caja con su guía (venta por botella). Si la tabla aún no existe en la base, el pedido ya guardó sus guías.
    if (nuevo === "enviado" && v.data.guias?.length) {
      const { error: eg } = await db.from("pedido_guias").insert(v.data.guias.map((g) => ({ pedido_id: id, paqueteria: v.data.paqueteria, guia: g, usuario_id: user.id, usuario_nombre: user.nombre })));
      if (eg) console.error("admin/pedidos: no se guardaron las guías", eg.code);
    }
    // Cancelado antes de enviarse: si sus botellas ya se habían descontado, regresan al inventario.
    if (nuevo === "cancelado") {
      const { error: e2 } = await db.rpc("devolver_inventario", { p_pedido: id, p_usuario_id: user.id, p_usuario_nombre: user.nombre });
      if (e2) console.error("admin/pedidos: no se devolvieron las botellas al inventario", e2.code);
    }
  }
  if (nuevo === "pagado" || nuevo === "cancelado") updateTag("catalogo");
  await audit(user, "estado", "pedidos", id, { folio: p.folio, estado }, { folio: p.folio, estado: nuevo, ...(detalle ? { detalle } : {}) });
  // Correos: pagado (cliente y equipo), en camino y entregado (cliente). Salen después de responder.
  const correo = nuevo === "pagado" || nuevo === "enviado" || nuevo === "entregado" ? nuevo : null;
  if (correo) after(() => enviarCorreosPedido(id, correo, origen));
  refresh();
  return { ok: true, message: `Listo: el pedido quedó “${ESTADO_LABEL[nuevo]}”.${correo ? " Le avisamos al cliente por correo." : ""}` };
}

export async function agregarNota(_prev: PedidoState, form: FormData): Promise<PedidoState> {
  const user = await requireAdmin(["admin", "atencion", "aliado"]);
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: SAVE_ERROR };
  const p = await leer(id);
  if (!p || !puedeVerPedido(user, { aliadoId: p.aliado_id })) return { error: "No puedes cambiar ese pedido." };
  const v = validarNota(String(form.get("nota") ?? ""));
  if (!v.ok) return { errors: v.errors };
  const { error } = await supabaseAdmin().from("pedido_eventos").insert({ pedido_id: id, tipo: "nota", detalle: v.data, usuario_id: user.id, usuario_nombre: user.nombre });
  if (error) return { error: SAVE_ERROR };
  await audit(user, "nota", "pedidos", id, null, { folio: p.folio });
  refresh();
  return { ok: true, message: "Nota agregada." };
}

/** Reenvía al cliente un correo de su pedido (admin o atención). Espera a Resend para decir si salió. */
export async function reenviarCorreo(id: string, tipo: TipoCorreo): Promise<PedidoState> {
  const user = await requireAdmin(["admin", "atencion"]);
  if (!UUID.test(id) || !(tipo in CORREO_LABEL)) return { error: SAVE_ERROR };
  const p = await leer(id);
  if (!p || !puedeVerPedido(user, { aliadoId: p.aliado_id })) return { error: "No puedes cambiar ese pedido." };
  const paso = PASO_CORREO[tipo];
  if (!paso || !puedeReenviar(tipo, p.estado as EstadoPedido, user.rol)) return { error: "Ese correo no se puede reenviar en el estado actual del pedido." };
  const ok = await reenviarCorreoCliente(id, paso, user.id);
  await audit(user, "reenviar_correo", "pedidos", id, null, { folio: p.folio, correo: CORREO_LABEL[tipo], enviado: ok });
  refresh();
  return ok ? { ok: true, message: `Reenviamos “${CORREO_LABEL[tipo]}” al cliente.` } : { error: "No se pudo reenviar el correo. Intenta otra vez en un momento." };
}
