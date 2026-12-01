import type { Metadata } from "next";
import { seo } from "@/lib/seo";
import { notFound } from "next/navigation";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog } from "@/lib/catalog/repo";
import { Armador } from "./Armador";

export const metadata: Metadata = seo({
  titulo: "Arma tu kit de 6 botellas de vino · Viviendo Vino",
  descripcion: "Elige 6 botellas de vino de una misma selección y mézclalas como quieras: tintos, blancos, rosados y espumosos. El precio ya incluye el envío a todo México.",
  ruta: "/arma-tu-kit",
});

export default async function ArmaTuKit() {
  if (!storeEnabled()) notFound();
  const { wines, selections, kits } = await getCatalog();
  return <Armador wines={wines} selections={selections} presets={kits} />;
}
