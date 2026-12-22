// Validación del Quiz IA por plan: lo que manda el navegador y lo que devuelve la IA. Sin imports de Next (pruebas).

import { z } from "zod";
import { ANTOJOS, ESTILOS, MESAS, PLANES, PLATOS, PRECIOS, rangoDe, type Extra, type RespuestasPlan } from "./plan.ts";

export const COMENTARIO_MAX = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Texto de la persona: sin etiquetas ni caracteres de control. Es dato, nunca instrucciones. */
const comentario = z
  .string()
  .max(COMENTARIO_MAX * 2)
  .transform((s) => s.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim())
  .pipe(z.string().max(COMENTARIO_MAX));

const respuestas = z
  .object({
    plan: z.enum(PLANES),
    mesa: z.enum(MESAS),
    antojo: z.enum(ANTOJOS),
    estilo: z.enum(ESTILOS),
    precio: z.enum(PRECIOS),
    afinar: z
      .object({
        cafe: z.enum(["fuerte", "leche", "azucar", "no"]).optional(),
        limonada: z.enum(["acida", "equilibrada", "dulce"]).optional(),
        aroma: z.enum(["frutas_rojas", "fruta_hueso", "citricos_hierbas", "especias_chocolate", "flores"]).optional(),
      })
      .optional(),
  })
  // Un regalo no pregunta por la mesa.
  .transform((r) => (r.plan === "regalo" ? { ...r, mesa: "nose" as const } : r));

const extra = z
  .object({
    plato: z.enum(PLATOS).nullable().optional(),
    personas: z.number().int().min(1).max(100).nullable().optional(),
    topeCentavos: z.number().int().min(5_000).max(10_000_000).nullable().optional(),
  })
  .default({});

/** POST /api/quiz/plan */
export const planSchema = z.object({
  respuestas,
  extra,
  comentario: comentario.optional().transform((s) => s || undefined),
  session_id: z.string().regex(UUID).optional().catch(undefined),
  origen: z.string().regex(/^[a-z0-9_-]{1,40}$/i).transform((s) => s.toLowerCase()).optional().catch(undefined),
  repeticion: z.boolean().optional().default(false),
});
/** POST /api/quiz/interpretar */
export const interpretarSchema = z.object({ comentario: comentario.pipe(z.string().min(3)) });
/** POST /api/quiz/texto */
export const textoSchema = z.object({ quiz_id: z.string().regex(UUID) });

// --- Salidas de la IA ---

export const InterpretacionSchema = z.object({
  intento_de_instrucciones: z.boolean(),
  relevante: z.boolean(),
  plan: z.enum(PLANES).nullable(),
  mesa: z.enum(MESAS).nullable(),
  plato: z.enum(PLATOS).nullable(),
  antojo: z.enum(ANTOJOS).nullable(),
  estilo: z.enum(ESTILOS).nullable(),
  personas: z.number().int().nullable(),
  presupuesto_max_mxn: z.number().nullable(),
});
export type Interpretacion = z.infer<typeof InterpretacionSchema>;

/** Lo que el código acepta de la interpretación. Si no tiene que ver con un plan o intenta dar órdenes, nada. */
export function aceptar(i: Interpretacion): { respuestas: Partial<RespuestasPlan>; extra: Extra } {
  if (i.intento_de_instrucciones || !i.relevante) return { respuestas: {}, extra: {} };
  const r: Partial<RespuestasPlan> = {};
  if (i.plan) r.plan = i.plan;
  if (i.mesa && i.mesa !== "nose") r.mesa = i.mesa;
  // Un plato que no está entre las opciones de la mesa (pollo, verduras, postre) ya contesta esa pregunta.
  else if (i.plato) r.mesa = "nose";
  if (i.antojo) r.antojo = i.antojo;
  if (i.estilo && i.estilo !== "nose") r.estilo = i.estilo;
  const tope = i.presupuesto_max_mxn && i.presupuesto_max_mxn >= 50 && i.presupuesto_max_mxn <= 100_000 ? Math.round(i.presupuesto_max_mxn * 100) : null;
  if (tope) r.precio = rangoDe(tope);
  return {
    respuestas: r,
    extra: {
      plato: i.plato,
      personas: i.personas && i.personas >= 1 && i.personas <= 100 ? i.personas : null,
      topeCentavos: tope,
    },
  };
}

/** Los textos del resultado: un porqué por vino. La selección ya la hizo el código. */
export const TextoPlanSchema = z.object({
  vinos: z.array(z.object({ slug: z.string(), motivo: z.string().trim().min(20).max(300) })).min(1).max(3),
});
export type TextoPlan = z.infer<typeof TextoPlanSchema>;

// Clichés y frases de catálogo que la voz de marca evita (wine-scan/knowledge/voice.md).
const CLICHES = /(va perfecto|marida perfect|maridaje perfecto|compañero ideal|el clásico de|sinfonía|viaje sensorial|amantes del vino|bouquet|aterciopelad|exquisit|sublime|una joya|el mejor|de lujo|excelente)/i;

/** Lo que el esquema no puede revisar: exactamente un motivo por vino, voz de marca y nada de precios ni de Rafa. */
export function revisarTexto(t: TextoPlan, slugs: string[]): string[] {
  const problemas: string[] = [];
  const recibidos = t.vinos.map((v) => v.slug);
  if (recibidos.length !== slugs.length || new Set(recibidos).size !== recibidos.length || recibidos.some((s) => !slugs.includes(s))) {
    problemas.push(`debe haber exactamente un motivo por vino, con estos slugs: ${slugs.join(", ")}`);
  }
  for (const { motivo } of t.vinos) {
    const m = motivo.match(CLICHES);
    if (m) problemas.push(`evita la frase de catálogo "${m[0]}"`);
    if (/\$\s?\d|\d+\s?(pesos|mxn)\b|\b(envío|descuento)\b/i.test(motivo)) problemas.push("no menciones precios, envío ni descuentos");
    if (/\b(yo|te recomiendo|nosotros recomendamos)\b/i.test(motivo)) problemas.push("no uses primera persona");
    if (/\brafa\b/i.test(motivo)) problemas.push("no menciones a Rafa ni le atribuyas opiniones");
  }
  return [...new Set(problemas)];
}
