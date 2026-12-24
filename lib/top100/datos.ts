import vinos from "./vinos.json" with { type: "json" };

// "Los 100 de Rafa 2026" (24 dic 2026). Los datos salen de la revista digital (vinos.json): nombres, notas de cata,
// maridajes y puntajes tal como se publicaron. precioPlacer (sobre 30) está en null donde la revista no lo imprime:
// al recibir el Excel de Rafa solo se completa vinos.json. Precio y existencias nunca van aquí: salen del catálogo.

export type Tipo = "tinto" | "blanco" | "rosado" | "espumoso";
export type Pais = "España" | "Italia" | "Francia" | "Estados Unidos" | "Argentina" | "México" | "Australia" | "Alemania";
export type VinoTop = {
  lugar: number;
  nombre: string;
  productor: string;
  /** null: sin añada en la revista. */
  anada: string | null;
  pais: Pais;
  region: string;
  tipo: Tipo;
  /** Sobre 100: ordena la lista. */
  puntaje: number;
  calidad: number | null;
  precioPlacer: number | null;
  recompra: number | null;
  nota: string;
  vaCon: string;
  /** Ficha en la tienda, solo los que vendemos. */
  slug: string | null;
};

export const TOP100 = vinos as VinoTop[];
export const TIPO_LABEL: Record<Tipo, string> = { tinto: "Tinto", blanco: "Blanco", rosado: "Rosado", espumoso: "Espumoso" };

/** Países de más a menos vinos. */
export const PAISES: { pais: Pais; vinos: number }[] = [...new Set(TOP100.map((v) => v.pais))]
  .map((pais) => ({ pais, vinos: TOP100.filter((v) => v.pais === pais).length }))
  .sort((a, b) => b.vinos - a.vinos);

/** "Seis de seis": los únicos con 26 de 30 en precio-placer, todos de la tienda. */
export const SEIS = [51, 56, 57, 61, 66, 67].map((n) => TOP100[n - 1]);

export const CAPITULOS = [
  { rango: "11 — 30", titulo: "Gran nivel", texto: "Grandes nombres de España, Italia, Francia y California. Aquí aparece la primera botella de Viviendo Vino: el Amarone de Levorato.", datos: "De 94 a 87 puntos" },
  { rango: "31 — 60", titulo: "Con carácter", texto: "Vinos de finca, blancos con personalidad y la mayor parte de las botellas que puedes pedir en Viviendo Vino.", datos: "De 87 a 85 puntos" },
  { rango: "61 — 100", titulo: "Para descubrir", texto: "Burbujas, rosados, blancos atlánticos y tintos para la mesa de todos los días. También, vinos de México.", datos: "De 85 a 80 puntos" },
];
