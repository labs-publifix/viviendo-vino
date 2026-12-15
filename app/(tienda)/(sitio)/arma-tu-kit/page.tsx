import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog } from "@/lib/catalog/repo";
import { Redirigir } from "./Redirigir";

// El armador de kits se quitó con la venta por botella (15 dic 2026). /arma-tu-kit y /arma-tu-kit?vino= los redirige
// next.config.ts (308) al catálogo y a la ficha. Aquí solo llegan los enlaces que agregaban botellas (?kit=…&agregar=1
// de kits prearmados y ?vinos= del Quiz IA, en correos o perfiles compartidos): se agregan y se va al carrito.
export const metadata: Metadata = { title: "Viviendo Vino", robots: { index: false, follow: true } };

export default async function ArmaTuKit() {
  if (!storeEnabled()) notFound();
  const { kits } = await getCatalog();
  return (
    <Suspense>
      <Redirigir kits={kits.map((k) => ({ slug: k.slug, name: k.name, items: k.items.map((i) => ({ slug: i.slug, quantity: i.quantity })) }))} />
    </Suspense>
  );
}
