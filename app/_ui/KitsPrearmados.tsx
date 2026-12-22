import type { PresetKit, SelectionInfo } from "@/lib/catalog/repo";
import type { Wine } from "@/lib/catalog/types";
import { KIT_IMAGES } from "@/lib/catalog/media";
import { notaEnvio } from "@/lib/envio/rules";
import type { EnvioPublico } from "@/lib/envio/repo";
import { formatMXN } from "@/lib/money";
import { AgregarVarias } from "./AgregarVino";
import { KitCard } from "./KitCard";

// Kits prearmados (venta por botella, 15 dic 2026): botellas recomendadas de una selección que se agregan juntas
// al carrito. Cada kit dice su envío real: gratis si llega al umbral de su selección; si no, cuánto cuesta.
/** Título de la sección: solo promete envío gratis si todos los kits lo tienen. */
export const etiquetaKits = (kits: readonly PresetKit[], umbralCentavos: number) => (kits.every((k) => k.totalCents >= umbralCentavos) ? "Kits con envío gratis" : "Kits prearmados");

export function KitsPrearmados({ kits, selections, wines, envio }: { kits: readonly PresetKit[]; selections: readonly SelectionInfo[]; wines: readonly Wine[]; envio: EnvioPublico }) {
  const agotados = new Set(wines.filter((w) => !w.available).map((w) => w.slug));
  return kits.map((k) => {
    const botellas = k.items.reduce((s, i) => s + i.quantity, 0);
    const nota = notaEnvio({ subtotalCentavos: k.totalCents, botellas }, envio.umbralCentavos, envio.tablas[k.selection] ?? []);
    const texto = nota.gratis ? "Envío gratis" : nota.cobroCentavos !== null ? `Envío ${formatMXN(nota.cobroCentavos)}` : "Envío según tu carrito";
    const disponible = k.items.every((i) => !agotados.has(i.slug));
    return (
      <KitCard
        key={k.slug}
        name={k.name}
        selectionName={selections.find((g) => g.id === k.selection)?.name}
        lines={k.items}
        totalCents={k.totalCents}
        savingsCents={k.savingsCents}
        imageUrl={k.imageUrl ?? KIT_IMAGES[k.slug]}
        envio={texto}
        accion={
          disponible ? (
            <AgregarVarias items={k.items.map((i) => ({ slug: i.slug, quantity: i.quantity }))} nombre={`Kit ${k.name}`} origen={k.slug}>
              Agregar las {botellas}
            </AgregarVarias>
          ) : (
            <span>Agotado por ahora</span>
          )
        }
      />
    );
  });
}
