import { storeEnabled } from "@/lib/catalog/enabled";
import { getIndiceBusqueda } from "@/lib/buscar/indice";

// Índice del buscador de la tienda (vinos y artículos publicados). Público: son los mismos datos del catálogo.
export async function GET() {
  if (!storeEnabled()) return new Response(null, { status: 404 });
  const indice = await getIndiceBusqueda();
  return Response.json(indice, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } });
}
