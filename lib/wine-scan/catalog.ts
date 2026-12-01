import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getCatalog } from "@/lib/catalog/repo";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { CATALOG_PROFILES } from "./knowledge";
import type { Candidato, PerfilCatalogo } from "./recommend";

// Vinos que Wine Scan puede sugerir: los perfiles de catalog-profiles.json que existen en Supabase y están
// disponibles, más los vinos dados de alta en el panel con su perfil de sabor (wine_profiles, con uvas). Precio,
// imagen y nombre salen siempre de Supabase, nunca del JSON.

export type CatalogWine = { slug: string; name: string; priceCents: number; imageUrl: string | null };

let warned = false;

/** Perfiles capturados en el panel para vinos que no están en catalog-profiles.json. */
async function perfilesDelPanel(): Promise<PerfilCatalogo[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("wine_profiles");
  const enJson = new Set(CATALOG_PROFILES.map((p) => p.slug));
  const { data, error } = await supabaseAdmin()
    .from("wine_profiles")
    .select("slug, nombre, grupo, cuerpo, acidez, tanino, dulzor, intensidad, perfil_confianza, uvas, pais, argumento, activo")
    .eq("activo", true);
  // Sin la migración del alta (columnas uvas, pais, argumento) solo se usan los del JSON.
  if (error || !data) return [];
  return data
    .filter((r) => !enJson.has(r.slug as string))
    .map((r) => ({
      slug: r.slug as string,
      nombre: r.nombre as string,
      pais: (r.pais as string | null) ?? "",
      region: "",
      uvas: (r.uvas as string[] | null) ?? [],
      grupo: r.grupo as string,
      perfil: { cuerpo: r.cuerpo, acidez: r.acidez, tanino: r.tanino, dulzor: r.dulzor, intensidad: r.intensidad } as PerfilCatalogo["perfil"],
      perfil_confianza: (r.perfil_confianza as PerfilCatalogo["perfil_confianza"]) ?? "media",
      argumento: (r.argumento as string | null) ?? "",
    }));
}

export async function getCandidates(): Promise<{ candidates: Candidato[]; wines: Map<string, CatalogWine> }> {
  const { wines } = await getCatalog();
  const bySlug = new Map(wines.map((w) => [w.slug, w]));

  const missing = CATALOG_PROFILES.filter((p) => !bySlug.has(p.slug)).map((p) => p.slug);
  if (missing.length > 0 && !warned) {
    warned = true;
    console.warn("wine-scan: perfiles sin producto en Supabase (no se recomiendan):", missing.join(", "));
  }

  const candidates: Candidato[] = [];
  const info = new Map<string, CatalogWine>();
  for (const p of [...CATALOG_PROFILES, ...(await perfilesDelPanel().catch(() => []))]) {
    const w = bySlug.get(p.slug);
    if (!w || !w.available) continue;
    // Sin frase propia, la descripción del vino en la tienda.
    candidates.push({ ...p, argumento: p.argumento || w.description, precioCentavos: w.priceCents });
    // El premio no se menciona en Wine Scan hasta confirmar concurso y año (catalog-profiles.json).
    info.set(p.slug, { slug: w.slug, name: w.name.replace(/\s*\(Double Gold\)/i, ""), priceCents: w.priceCents, imageUrl: w.imageUrl });
  }
  return { candidates, wines: info };
}
