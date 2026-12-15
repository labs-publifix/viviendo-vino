import type { Metadata } from "next";
import { getCatalogoPanel } from "@/lib/admin/catalogo";
import { requireAdmin } from "@/lib/admin/session";
import { VinosList } from "./VinosList";

export const metadata: Metadata = { title: "Vinos · Catálogo" };

export default async function Page({ searchParams }: PageProps<"/admin/catalogo/vinos">) {
  const user = await requireAdmin(["admin", "aliado", "atencion"]);
  const { vinos, aliados } = await getCatalogoPanel(user);
  const estado = (await searchParams).estado;
  return (
    <VinosList
      editable={user.rol === "admin"}
      inventario={user.rol !== "atencion"}
      verAliado={user.rol !== "aliado"}
      filtroInicial={typeof estado === "string" ? estado : ""}
      vinos={vinos.map((v) => ({ id: v.id, nombre: v.nombre, productor: v.productor, anada: v.anada, aliadoId: v.aliadoId, aliado: v.aliado, precioCentavos: v.precioCentavos, precioAntesCentavos: v.precioAntesCentavos, precioAliadoCentavos: v.precioAliadoCentavos, imagen: v.imagen, existencias: v.existencias, apartadas: v.apartadas, activo: v.activo, destacado: v.destacado, tipo: v.tipo }))}
      aliados={aliados}
    />
  );
}
