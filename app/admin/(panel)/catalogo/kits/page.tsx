import type { Metadata } from "next";
import { getCatalogoPanel } from "@/lib/admin/catalogo";
import { getEnvioPublico } from "@/lib/envio/repo";
import { requireAdmin } from "@/lib/admin/session";
import { KitsManager } from "./KitsManager";

export const metadata: Metadata = { title: "Kits prearmados · Catálogo" };

export default async function Page() {
  const user = await requireAdmin(["admin"]);
  const { kits, vinos, aliados } = await getCatalogoPanel(user);
  const envio = await getEnvioPublico(aliados.map((a) => a.id));
  return (
    <KitsManager
      envio={envio}
      kits={kits}
      vinos={vinos.map((v) => ({ id: v.id, nombre: v.nombre, aliadoId: v.aliadoId, precioCentavos: v.precioCentavos ?? 0, activo: v.activo, disponible: v.disponible }))}
      aliados={aliados}
    />
  );
}
