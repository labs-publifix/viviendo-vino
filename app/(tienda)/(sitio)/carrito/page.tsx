import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog } from "@/lib/catalog/repo";
import { getEnvioPublico } from "@/lib/envio/repo";
import { Carrito } from "./Carrito";

export const metadata: Metadata = {
  title: "Carrito · Viviendo Vino",
  robots: { index: false, follow: false },
};

export default async function CarritoPage() {
  if (!storeEnabled()) notFound();
  const { wines, selections } = await getCatalog();
  const envio = await getEnvioPublico(selections.map((g) => g.id));
  return (
    <Carrito
      wines={wines.map((w) => ({
        slug: w.slug,
        name: w.name,
        producer: w.producer,
        selection: w.selection,
        selectionName: w.selectionName,
        priceCents: w.priceCents,
        compareAtCents: w.compareAtCents ?? null,
        imageUrl: w.imageUrl,
        stock: w.stock ?? null,
      }))}
      umbralCentavos={envio.umbralCentavos}
      maxBotellas={envio.maxBotellas}
    />
  );
}
