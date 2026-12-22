// Base del Quiz IA: los tipos del catálogo con perfil de sabor, el parecido entre un gusto y un vino, y los 6 perfiles.
// Qué se recomienda lo decide plan.ts. Los tipos Kit, Rol y Aviso son de la versión anterior (caja de 6): solo los usan
// los resultados que ya se compartieron. Lógica pura, igual en el servidor y en las pruebas.

export type Eje = "cuerpo" | "acidez" | "tanino" | "dulzor" | "intensidad";
export type Ejes = Record<Eje, number>;
/** Familia de color: "blanco" incluye el rosado. */
export type Familia = "blanco" | "tinto" | "espumoso";
export type PerfilConfig = { id: string; nombre: string; familia: Familia; vector: Ejes; aromas: string[] };

export type QuizWine = {
  slug: string;
  nombre: string;
  /** Selección (id del aliado). */
  grupo: string;
  familia: Familia;
  perfil: Ejes;
  aromas: string[];
  ocasiones: string[];
  platos: string[];
  rol: "basico" | "descubrimiento" | "especial";
  priceCents: number;
  available: boolean;
};
export type PresetKit = { slug: string; items: { slug: string; quantity: number }[] };
export type QuizCatalog = { wines: QuizWine[]; presets: PresetKit[] };

// --- Versión anterior: caja de 6 (resultados guardados) ---

export type Rol = "zona" | "cerca" | "reto";
export type KitLine = { slug: string; cantidad: number; rol: Rol; score: number };
export type Kit = { familia: Familia; grupo: string; lineas: KitLine[]; totalCentavos: number; afinidad: number };
export type Aviso =
  | { tipo: "dulce" }
  | { tipo: "sin_coincidencia" }
  | { tipo: "presupuesto"; familia: Familia; minimoCentavos: number; alternativa: Familia }
  | { tipo: "presupuesto_sin_alternativa"; minimoCentavos: number }
  | { tipo: "color_comentario" };

// --- Afinidad y perfil ---

const EJES: Eje[] = ["cuerpo", "acidez", "tanino", "dulzor", "intensidad"];
const PESOS: Ejes = { cuerpo: 1, acidez: 1, tanino: 1, dulzor: 0.75, intensidad: 0.75 };
const r4 = (n: number) => Math.round(n * 10000) / 10000;

/** Perfil más cercano (distancia ponderada menos un bono por aromas en común); empate: el primero de la configuración. */
export function assignProfile(vector: Ejes, familias: Familia[], aromas: string[], perfiles: PerfilConfig[]): PerfilConfig {
  const candidatos = perfiles.filter((p) => familias.includes(p.familia));
  const lista = candidatos.length ? candidatos : perfiles;
  let mejor = lista[0];
  let mejorD = Infinity;
  for (const p of lista) {
    const d = EJES.reduce((s, e) => s + PESOS[e] * Math.abs(vector[e] - p.vector[e]), 0) - 0.25 * aromas.filter((a) => p.aromas.includes(a)).length;
    if (d < mejorD - 1e-9) {
      mejor = p;
      mejorD = d;
    }
  }
  return mejor;
}

/** Parecido del vino al perfil del usuario, de 0 a 1. El tanino solo cuenta en tintos (los demás no tienen). */
export function affinity(u: Ejes, w: QuizWine): number {
  const ejes = EJES.filter((e) => e !== "tanino" || w.familia === "tinto");
  const suma = ejes.reduce((s, e) => s + PESOS[e] * Math.abs(u[e] - w.perfil[e]), 0);
  const pesos = ejes.reduce((s, e) => s + PESOS[e], 0);
  return r4(1 - suma / pesos / 4);
}
