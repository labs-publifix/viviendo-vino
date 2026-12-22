import "server-only";
import { createHash } from "node:crypto";
import { getEnvioPublico } from "@/lib/envio/repo";
import { getQuizCatalog } from "./catalog";
import { PERFILES, TEXTOS } from "./config";
import type { Extra, Recomendacion, RespuestasPlan } from "./plan";
import { PROMPT_VERSION } from "./plan-prompt";
import { armarResultado, type ResultadoPlan, type SesionPlan } from "./plan-result";

/** Una sesión guardada (o recién hecha) → lo que se muestra, con los precios, existencias y envíos de hoy. */
export async function resultadoDe(s: SesionPlan): Promise<ResultadoPlan | null> {
  const store = await getQuizCatalog();
  const envio = await getEnvioPublico(store.groups.map((g) => g.code));
  return armarResultado(s, { vinos: store.catalog.wines, tienda: store.info, envio, perfiles: PERFILES, textos: TEXTOS.vinos });
}

/** Llave del texto guardado: mismas respuestas y mismos vinos → mismo texto. */
export function hashTexto(r: RespuestasPlan, extra: Extra, rec: Recomendacion): string {
  const payload = [PROMPT_VERSION, r.plan, r.mesa, r.antojo, r.estilo, extra.plato ?? null, extra.personas ?? null, rec.vinos.map((v) => [v.slug, v.rol])];
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
