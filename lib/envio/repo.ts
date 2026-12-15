import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { CONFIG_ENVIO_INICIAL, TARIFA_ESTANDAR, ordenarTarifa, type ConfigEnvio, type Tarifa } from "./rules";

// Configuración y tablas de envío, leídas de la base sin caché (el cobro siempre usa lo vigente). Solo el servidor las
// lee. Si la base todavía no tiene el SQL de venta por botella, se usan los valores iniciales del plan.

export type DatosEnvio = {
  ventaPorBotella: boolean;
  config: ConfigEnvio;
  /** Tabla de cada aliado pedido: la suya si tiene, si no la estándar. */
  tablaDe: (aliadoId: string) => Tarifa[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIN_SQL = new Set(["42P01", "42703", "PGRST205"]);

export async function getDatosEnvio(aliadoIds: readonly string[] = []): Promise<DatosEnvio> {
  const db = supabaseAdmin();
  const ids = aliadoIds.filter((id) => UUID.test(id));
  const [cfg, tarifas] = await Promise.all([
    db.from("configuracion_envios").select("venta_por_botella, umbral_centavos, apoyo_bps, max_botellas").eq("id", true).maybeSingle(),
    db.from("tarifas_envio").select("aliado_id, hasta_botellas, cobro_centavos, costo_centavos").or(ids.length ? `aliado_id.is.null,aliado_id.in.(${ids.join(",")})` : "aliado_id.is.null"),
  ]);
  for (const r of [cfg, tarifas]) {
    if (r.error && !SIN_SQL.has(r.error.code ?? "")) {
      console.error("envio: no se pudo leer la configuración", r.error.code);
      throw new Error("No se pudo leer la configuración de envíos.");
    }
  }
  const c = cfg.data;
  const config: ConfigEnvio = c
    ? { umbralCentavos: Number(c.umbral_centavos), apoyoBps: Number(c.apoyo_bps), maxBotellas: Number(c.max_botellas) }
    : CONFIG_ENVIO_INICIAL;

  const filas = (tarifas.data ?? []) as { aliado_id: string | null; hasta_botellas: number; cobro_centavos: number; costo_centavos: number }[];
  const por = new Map<string, Tarifa[]>();
  for (const f of filas) {
    const k = f.aliado_id ?? "";
    por.set(k, [...(por.get(k) ?? []), { hastaBotellas: Number(f.hasta_botellas), cobroCentavos: Number(f.cobro_centavos), costoCentavos: Number(f.costo_centavos) }]);
  }
  const estandar = por.get("")?.length ? ordenarTarifa(por.get("")!) : TARIFA_ESTANDAR;
  return {
    ventaPorBotella: c?.venta_por_botella === true,
    config,
    tablaDe: (aliadoId) => (por.get(aliadoId)?.length ? ordenarTarifa(por.get(aliadoId)!) : estandar),
  };
}

/** Lo que la tienda muestra del envío (umbral y tablas de cobro), con caché: portada, catálogo y fichas. */
export type EnvioPublico = { umbralCentavos: number; maxBotellas: number; tablas: Record<string, Tarifa[]> };

export async function getEnvioPublico(aliadoIds: readonly string[]): Promise<EnvioPublico> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo", "envios");
  try {
    const d = await getDatosEnvio(aliadoIds);
    return { umbralCentavos: d.config.umbralCentavos, maxBotellas: d.config.maxBotellas, tablas: Object.fromEntries(aliadoIds.map((id) => [id, d.tablaDe(id)])) };
  } catch {
    return { umbralCentavos: CONFIG_ENVIO_INICIAL.umbralCentavos, maxBotellas: CONFIG_ENVIO_INICIAL.maxBotellas, tablas: {} };
  }
}
