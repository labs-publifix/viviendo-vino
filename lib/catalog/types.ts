// Tipos del catálogo. La fuente de verdad es Supabase (lib/catalog/repo.ts).

import type { AudioVino } from "@/lib/audio/rules";

export const CATEGORIES = ["blancos-rosado", "tintos", "espumosos"] as const;
export type Category = (typeof CATEGORIES)[number];

export type WineType = "blanco" | "rosado" | "tinto" | "espumoso";

export type Wine = {
  id: string;
  slug: string;
  /** Nombre oficial del Excel del aliado: "Chardonnay Vento IGT 2024". */
  name: string;
  producer: string;
  category: Category;
  /** Selección (aliado) a la que pertenece: un kit solo lleva vinos de una misma selección. Es el id del aliado. */
  selection: string;
  /** Alias de su selección (aliados.nombre_publico). El nombre real del aliado nunca llega a la tienda. */
  selectionName: string;
  type: WineType;
  grape: string | null;
  region: string | null;
  appellation: string | null;
  vintage: number | null;
  volumeMl: number;
  priceCents: number;
  /** Precio "antes", tachado en la tienda si es mayor que priceCents (solo informativo; se cobra priceCents). */
  compareAtCents?: number | null;
  award: string | null;
  /** Calificación de 1 a 100 y quién la otorga (opcional). */
  rating?: { points: number; source: string | null } | null;
  /** Descripción en voz de marca (la del aliado se guarda aparte y no se publica). */
  description: string;
  imageUrl: string | null;
  available: boolean;
  /** Botellas que se pueden vender hoy (existencias − apartados, con tope de 60). null = sin dato (base sin el SQL del inventario). */
  stock?: number | null;
  /** Marcado en el panel para la portada (Vinos destacados). */
  featured?: boolean;
  /** La voz de Rafa: audio de ~45 s sobre el vino. null/ausente si aún no tiene. */
  audio?: AudioVino | null;
};

export const CATEGORY_LABELS: Record<Category, string> = {
  "blancos-rosado": "Blancos y rosados",
  tintos: "Tintos",
  espumosos: "Espumosos",
};

export const TYPE_LABELS: Record<WineType, string> = {
  blanco: "Blanco",
  rosado: "Rosado",
  tinto: "Tinto",
  espumoso: "Espumoso",
};
