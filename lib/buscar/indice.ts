import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getCatalog } from "@/lib/catalog/repo";
import { getArticles } from "@/lib/blog/content";
import { aBuscable, type IndiceBusqueda } from "./rules";

// Índice del buscador: los vinos activos (con su selección, nunca el nombre real del aliado) y los artículos
// publicados. Solo datos que la tienda ya muestra. Se cachea igual que el catálogo y el blog.
export async function getIndiceBusqueda(): Promise<IndiceBusqueda> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo", "blog");
  const [{ wines }, articles] = await Promise.all([getCatalog(), getArticles()]);
  return {
    vinos: wines.map(aBuscable),
    articulos: articles.filter((a) => !a.programado && !a.ejemplo).map((a) => ({ slug: a.slug, titulo: a.titulo, categoria: a.categoria, extracto: a.extracto })),
  };
}
