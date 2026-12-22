import type { Metadata } from "next";
import { PERFIL_VACIO } from "@/lib/admin/alta-rules";
import { getCatalogoPanel } from "@/lib/admin/catalogo";
import { requireAdmin } from "@/lib/admin/session";
import { VinoForm } from "../VinoForm";

export const metadata: Metadata = { title: "Agregar vino · Catálogo" };

export default async function Page() {
  const user = await requireAdmin(["admin"]);
  const { vinos, categorias, aliados } = await getCatalogoPanel(user);
  return (
    <VinoForm
      // Con varios aliados no se elige uno por defecto: hay que decidir a quién pertenece el vino.
      vino={{ aliadoId: aliados.length === 1 ? aliados[0].id : "", nombre_oficial: "", productor: "", categoria_slug: "", tipo: "", uva: "", region: "", denominacion: "", anada: "", volumen_ml: "750", grado_alcohol: "", precioCentavos: null, precioAntesCentavos: null, precioAliadoCentavos: null, premio: "", puntuacion: "", puntuacion_fuente: "", descripcion: "", descripcion_aliado: "", imagen: null, activo: true, destacado: false, kits: [], perfil: PERFIL_VACIO }}
      categorias={categorias}
      aliados={aliados}
      otrosDestacados={vinos.filter((x) => x.destacado).length}
    />
  );
}
