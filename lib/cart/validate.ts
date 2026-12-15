import "server-only";
import { z } from "zod";
import { getCatalog, getDisponibles } from "@/lib/catalog/repo";
import { KIT_SIZE, MAX_KITS, stockIssues, validateKit, type KitLine, type KitValidation, type KitWine, type StockIssue } from "@/lib/kit/rules";
import { validarLineas, type Linea } from "@/lib/cart/lineas";
import { envioSeleccion, type EnvioSeleccion } from "@/lib/envio/rules";
import { getDatosEnvio } from "@/lib/envio/repo";

// Validación del carrito en el servidor: forma de la petición (zod), reglas del kit, precios tomados de la base y
// existencias del momento (sin caché, sumando todos los kits). Lo que mande el navegador solo aporta slugs y cantidades.

export const cartSchema = z.object({
  kits: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        items: z
          .array(
            z.object({
              slug: z.string().regex(/^[a-z0-9-]{1,120}$/),
              quantity: z.number().int().min(1).max(KIT_SIZE),
            }),
          )
          .min(1)
          .max(KIT_SIZE),
      }),
    )
    .max(MAX_KITS),
});
export type CartInput = z.infer<typeof cartSchema>;

export type ValidatedKit = { id?: string; selectionName?: string } & KitValidation;
export type CartValidation = { ok: boolean; kits: ValidatedKit[]; totalCents: number; stockIssues: StockIssue[] };

/**
 * `propias`: botellas que esta misma persona ya tiene apartadas (su pago en curso). Cuentan como suyas: si no,
 * su propio apartado la dejaría sin existencias al volver al carrito o al checkout.
 */
export async function validateCart(input: CartInput, propias?: ReadonlyMap<string, number>): Promise<CartValidation> {
  const [catalog, disponibles] = await Promise.all([getCatalog(), getDisponibles()]);
  // Existencias frescas: el catálogo en caché puede tener unos minutos.
  const wines = new Map<string, KitWine>(
    catalog.wines.map((w) => {
      const stock = disponibles ? (disponibles.get(w.id) ?? 0) + (propias?.get(w.slug) ?? 0) : (w.stock ?? null);
      return [w.slug, { ...w, stock, available: stock === null ? w.available : stock > 0 }];
    }),
  );
  const selectionNames = new Map(catalog.selections.map((g) => [g.id, g.name]));

  const kits: ValidatedKit[] = input.kits.map((k) => {
    const result = validateKit(k.items, wines);
    return { id: k.id, ...result, ...(result.ok ? { selectionName: selectionNames.get(result.selection) } : {}) };
  });
  const issues = stockIssues(input.kits.map((k) => k.items), wines);
  const ok = kits.every((k) => k.ok) && issues.length === 0;
  const totalCents = kits.reduce((s, k) => s + (k.ok ? k.totalCents : 0), 0);
  return { ok, kits, totalCents, stockIssues: issues };
}

// ---------- Venta por botella ----------

export const lineasSchema = z
  .array(z.object({ slug: z.string().regex(/^[a-z0-9-]{1,120}$/), quantity: z.number().int().min(1).max(48) }))
  .max(48);

export type GrupoCarrito = {
  selection: string;
  selectionName?: string;
  lines: KitLine[];
  botellas: number;
  subtotalCents: number;
  /** null si no se pudo calcular (el aliado no tiene tabla que cubra esas botellas). */
  envio: EnvioSeleccion | null;
};
export type CarritoBotellas = {
  ok: boolean;
  /** Mensaje del carrito completo (vacío, más botellas que el tope, un vino que ya no está…). */
  error?: string;
  grupos: GrupoCarrito[];
  botellas: number;
  subtotalCents: number;
  envioCents: number;
  totalCents: number;
  stockIssues: StockIssue[];
  maxBotellas: number;
  umbralCentavos: number;
};

/**
 * Carrito por botella: precios y existencias de la base (sin caché) y el envío de cada selección con la configuración
 * vigente. `propias`: botellas que esta persona ya tiene apartadas (su pago en curso).
 */
export async function validarCarritoBotellas(lineas: readonly Linea[], propias?: ReadonlyMap<string, number>): Promise<CarritoBotellas> {
  const [catalog, disponibles] = await Promise.all([getCatalog(), getDisponibles()]);
  const wines = new Map<string, KitWine>(
    catalog.wines.map((w) => {
      const stock = disponibles ? (disponibles.get(w.id) ?? 0) + (propias?.get(w.slug) ?? 0) : (w.stock ?? null);
      return [w.slug, { ...w, stock, available: stock === null ? w.available : stock > 0 }];
    }),
  );
  const selectionNames = new Map(catalog.selections.map((g) => [g.id, g.name]));
  const datos = await getDatosEnvio(catalog.selections.map((g) => g.id));
  const base = { maxBotellas: datos.config.maxBotellas, umbralCentavos: datos.config.umbralCentavos };
  const vacio = { grupos: [], botellas: 0, subtotalCents: 0, envioCents: 0, totalCents: 0, stockIssues: [], ...base };
  // Interruptor de la venta por botella (Configuración › Envíos): apagado, no se aparta ni se cobra por botella.
  if (!datos.ventaPorBotella) return { ok: false, error: "Estamos actualizando la tienda. Vuelve a intentar en unos minutos.", ...vacio };

  const v = validarLineas(lineas, wines, datos.config.maxBotellas);
  if (!v.ok) return { ok: v.error === "empty", ...(v.error === "empty" ? {} : { error: v.message }), ...vacio };
  const grupos: GrupoCarrito[] = v.grupos.map((g) => {
    const e = envioSeleccion({ subtotalCentavos: g.subtotalCents, botellas: g.botellas }, datos.config, datos.tablaDe(g.selection));
    return { ...g, selectionName: selectionNames.get(g.selection), envio: e.ok ? e : null };
  });
  const issues = stockIssues([lineas], wines);
  const envioCents = grupos.reduce((s, g) => s + (g.envio?.clienteCentavos ?? 0), 0);
  const ok = issues.length === 0 && grupos.every((g) => g.envio !== null);
  return {
    ok,
    ...(grupos.some((g) => g.envio === null) ? { error: "No pudimos calcular el envío de una selección. Escríbenos a hola@viviendovino.com." } : {}),
    grupos,
    botellas: v.botellas,
    subtotalCents: v.totalCents,
    envioCents,
    totalCents: v.totalCents + envioCents,
    stockIssues: issues,
    ...base,
  };
}
