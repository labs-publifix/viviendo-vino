import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/session";
import { CONFIG_ENVIO_INICIAL, TARIFA_ESTANDAR, ordenarTarifa, type Tarifa } from "@/lib/envio/rules";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { EnviosPanel, type AliadoEnvio } from "./EnviosPanel";

export const metadata: Metadata = { title: "Envíos · Configuración" };

export default async function Page() {
  await requireAdmin(["admin"]);
  const db = supabaseAdmin();
  const [cfg, tarifas, aliados] = await Promise.all([
    db.from("configuracion_envios").select("venta_por_botella, umbral_centavos, apoyo_bps, max_botellas").eq("id", true).maybeSingle(),
    db.from("tarifas_envio").select("aliado_id, hasta_botellas, cobro_centavos, costo_centavos"),
    db.from("aliados").select("id, nombre, nombre_publico, codigo_postal_origen, baja_at").order("created_at"),
  ]);
  const por = new Map<string, Tarifa[]>();
  for (const f of tarifas.data ?? []) {
    const k = String(f.aliado_id ?? "");
    por.set(k, [...(por.get(k) ?? []), { hastaBotellas: Number(f.hasta_botellas), cobroCentavos: Number(f.cobro_centavos), costoCentavos: Number(f.costo_centavos) }]);
  }
  const c = cfg.data;
  const lista: AliadoEnvio[] = (aliados.data ?? [])
    .filter((a) => !a.baja_at)
    .map((a) => ({ id: a.id, nombre: a.nombre, alias: a.nombre_publico ?? "", cp: a.codigo_postal_origen ?? "", tabla: por.has(a.id) ? ordenarTarifa(por.get(a.id)!) : null }));
  return (
    <EnviosPanel
      sinSql={Boolean(cfg.error)}
      ventaPorBotella={c?.venta_por_botella === true}
      umbralCentavos={Number(c?.umbral_centavos ?? CONFIG_ENVIO_INICIAL.umbralCentavos)}
      apoyoBps={Number(c?.apoyo_bps ?? CONFIG_ENVIO_INICIAL.apoyoBps)}
      maxBotellas={Number(c?.max_botellas ?? CONFIG_ENVIO_INICIAL.maxBotellas)}
      estandar={por.get("")?.length ? ordenarTarifa(por.get("")!) : TARIFA_ESTANDAR}
      aliados={lista}
    />
  );
}
