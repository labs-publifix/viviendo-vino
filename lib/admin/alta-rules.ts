// Alta de aliados y vinos desde el panel (Etapa 3): perfil de sabor de un vino (Quiz IA y Wine Scan) y lista de lo que
// le falta a un aliado para publicarse en la tienda. Lógica pura, sin imports de Next, para el panel y las pruebas.

export const EJES_PERFIL = ["cuerpo", "acidez", "tanino", "dulzor", "intensidad"] as const;
export type EjePerfil = (typeof EJES_PERFIL)[number];

/** Escalas del perfil (las mismas de wine_profiles y del Quiz IA). */
export const NIVELES_PERFIL: Record<EjePerfil, string[]> = {
  cuerpo: ["", "1 · Ligero", "2 · Ligero a medio", "3 · Medio", "4 · Medio-alto", "5 · Pleno"],
  acidez: ["", "1 · Suave", "2 · Moderada", "3 · Media", "4 · Fresca", "5 · Muy fresca"],
  tanino: ["0 · Sin tanino", "1 · Muy suave", "2 · Suave", "3 · Medio", "4 · Firme", "5 · Muy marcado"],
  dulzor: ["", "1 · Seco", "2 · Seco con fruta madura", "3 · Semiseco", "4 · Semidulce", "5 · Dulce"],
  intensidad: ["", "1 · Discreta", "2 · Suave", "3 · Media", "4 · Intensa", "5 · Muy intensa"],
};
export const NOMBRE_EJE: Record<EjePerfil, string> = { cuerpo: "Cuerpo", acidez: "Acidez", tanino: "Tanino", dulzor: "Dulzor", intensidad: "Intensidad aromática" };

// Vocabulario del Quiz IA (quiz/config/preguntas.json y lib/quiz/schema.ts).
export const AROMAS: Record<string, string> = {
  citricos_hierbas: "Cítricos y hierbas",
  fruta_hueso: "Durazno y fruta de hueso",
  flores: "Flores",
  frutas_rojas: "Frutas rojas",
  especias_chocolate: "Especias y chocolate",
};
export const OCASIONES: Record<string, string> = {
  diario: "Para el día a día",
  amigos: "Reuniones con amigos",
  pareja: "Cenas en pareja",
  regalo: "Para regalar",
  explorar: "Para explorar",
};
export const PLATOS: Record<string, string> = {
  pescados_mariscos: "Pescados y mariscos",
  aves_cerdo: "Aves y cerdo",
  carnes_rojas: "Carnes rojas",
  pastas_pizza: "Pastas y pizza",
  quesos_botanas: "Quesos y botanas",
  picante: "Comida picante",
  vegetariano: "Vegetariano",
  postres: "Postres",
};
export const ROLES: Record<string, string> = {
  basico: "Básico: el de todos los días",
  descubrimiento: "Descubrimiento: para probar algo distinto",
  especial: "Especial: para una ocasión",
};

export type PerfilInput = {
  cuerpo: string;
  acidez: string;
  tanino: string;
  dulzor: string;
  intensidad: string;
  rol: string;
  aromas: string[];
  ocasiones: string[];
  platos: string[];
  pais: string;
  argumento: string;
};
export const PERFIL_VACIO: PerfilInput = { cuerpo: "", acidez: "", tanino: "", dulzor: "", intensidad: "", rol: "", aromas: [], ocasiones: [], platos: [], pais: "", argumento: "" };

/** Fila de wine_profiles → lo que muestra el formulario. */
export function perfilDeFila(r: Record<string, unknown> | null | undefined): PerfilInput {
  if (!r) return PERFIL_VACIO;
  const n = (k: string) => (r[k] === null || r[k] === undefined ? "" : String(r[k]));
  const xs = (k: string) => (Array.isArray(r[k]) ? (r[k] as string[]) : []);
  return {
    cuerpo: n("cuerpo"),
    acidez: n("acidez"),
    tanino: n("tanino"),
    dulzor: n("dulzor"),
    intensidad: n("intensidad"),
    rol: n("rol_kit"),
    aromas: xs("familias_aromaticas"),
    ocasiones: xs("ocasiones"),
    platos: xs("platos"),
    pais: n("pais"),
    argumento: n("argumento"),
  };
}

export type PerfilLimpio = {
  cuerpo: number;
  acidez: number;
  tanino: number;
  dulzor: number;
  intensidad: number;
  rol_kit: "basico" | "descubrimiento" | "especial";
  familias_aromaticas: string[];
  ocasiones: string[];
  platos: string[];
  pais: string | null;
  argumento: string | null;
};

const limpiar = (t: string) => String(t ?? "").replace(/\s+/g, " ").trim();

/**
 * Perfil de sabor de un vino. Es opcional: si no se llenó ningún eje, devuelve null (el vino se vende igual, pero no
 * entra al Quiz IA ni a Wine Scan). Si se empezó, todo lo necesario para recomendarlo es obligatorio.
 */
export function validarPerfil(i: PerfilInput, tipo: string): { ok: true; data: PerfilLimpio | null } | { ok: false; errors: Record<string, string> } {
  const ejes = EJES_PERFIL.filter((k) => !(k === "tanino" && tipo !== "tinto"));
  const vacio = ejes.every((k) => !limpiar(i[k])) && !i.rol && !i.aromas.length && !i.ocasiones.length && !i.platos.length;
  if (vacio) return { ok: true, data: null };
  const e: Record<string, string> = {};
  const num = (k: EjePerfil) => {
    const n = Number(limpiar(i[k]));
    const min = k === "tanino" ? 0 : 1;
    if (!limpiar(i[k]) || !Number.isInteger(n) || n < min || n > 5) {
      e[`perfil_${k}`] = `Elige ${NOMBRE_EJE[k].toLowerCase()}.`;
      return 0;
    }
    return n;
  };
  const valores = Object.fromEntries(EJES_PERFIL.map((k) => [k, k === "tanino" && tipo !== "tinto" ? 0 : num(k)])) as Record<EjePerfil, number>;
  if (!(i.rol in ROLES)) e.perfil_rol = "Elige su papel en la compra.";
  const lista = (xs: string[], vocab: Record<string, string>, campo: string, texto: string) => {
    const ok = [...new Set(xs)].filter((x) => x in vocab);
    if (!ok.length) e[campo] = texto;
    return ok;
  };
  const aromas = lista(i.aromas, AROMAS, "perfil_aromas", "Marca al menos un aroma.");
  const ocasiones = lista(i.ocasiones, OCASIONES, "perfil_ocasiones", "Marca al menos una ocasión.");
  const platos = lista(i.platos, PLATOS, "perfil_platos", "Marca al menos un tipo de comida.");
  const pais = limpiar(i.pais);
  if (pais.length > 60) e.perfil_pais = "Usa máximo 60 caracteres.";
  const argumento = String(i.argumento ?? "").trim();
  if (argumento.length > 400) e.perfil_argumento = "Usa máximo 400 caracteres.";
  if (Object.keys(e).length) return { ok: false, errors: e };
  return {
    ok: true,
    data: { ...valores, rol_kit: i.rol as PerfilLimpio["rol_kit"], familias_aromaticas: aromas, ocasiones, platos, pais: pais || null, argumento: argumento || null },
  };
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Uvas conocidas (ids de wine-scan/knowledge/grapes.json) que menciona el campo "Uva" del vino. */
export function uvasDeTexto(texto: string | null | undefined, uvas: { id: string; nombre: string }[]): string[] {
  const norm = (x: string) => ` ${sinAcentos(x).replace(/[^a-z0-9]+/g, " ").trim()} `;
  let t = norm(texto ?? "");
  const out: string[] = [];
  // Las más largas primero, y lo que ya coincidió se quita: "Cabernet Sauvignon" no cuenta también como "Sauvignon".
  for (const u of [...uvas].sort((a, b) => b.nombre.length - a.nombre.length)) {
    const nombre = norm(u.nombre.split(",")[0]);
    if (nombre.trim() && t.includes(nombre)) {
      out.push(u.id);
      t = t.replace(nombre, " ");
    }
  }
  return out;
}

// ---------- Listo para vender ----------

export type EstadoAlta = {
  alias: boolean;
  presentacion: boolean;
  plazo: boolean;
  clabe: boolean;
  personas: number;
  /** Vinos visibles (activos) del aliado. */
  vinos: number;
  /** Botellas en existencia sumando sus vinos visibles. */
  botellas: number;
  conFoto: number;
  conPerfil: number;
  /** Código postal de origen capturado (de ahí salen sus envíos). */
  cpOrigen: boolean;
};
export type PasoAlta = { texto: string; ok: boolean; requerido: boolean };

/** Lo que tiene y lo que le falta a un aliado para venderse. Los requeridos impiden publicarlo en la tienda. */
export function pasosAlta(a: EstadoAlta): PasoAlta[] {
  return [
    { texto: "Nombre en la tienda", ok: a.alias, requerido: true },
    { texto: a.vinos ? `${a.vinos} ${a.vinos === 1 ? "vino" : "vinos"} con precio acordado y precio al público` : "Al menos un vino con precio acordado y precio al público", ok: a.vinos > 0, requerido: true },
    { texto: a.vinos ? `Botellas en existencia: ${a.botellas}` : "Botellas en existencia", ok: a.botellas > 0, requerido: true },
    { texto: "Código postal de origen de sus envíos", ok: a.cpOrigen, requerido: true },
    { texto: a.vinos ? `Fotos de las botellas (${a.conFoto} de ${a.vinos})` : "Fotos de las botellas", ok: a.vinos > 0 && a.conFoto >= a.vinos, requerido: false },
    { texto: a.vinos ? `Perfil de sabor para el Quiz IA y Wine Scan (${a.conPerfil} de ${a.vinos})` : "Perfil de sabor para el Quiz IA y Wine Scan", ok: a.vinos > 0 && a.conPerfil >= a.vinos, requerido: false },
    { texto: "Presentación de la selección", ok: a.presentacion, requerido: false },
    { texto: "Texto de entrega", ok: a.plazo, requerido: false },
    { texto: "CLABE para transferencias", ok: a.clabe, requerido: false },
    { texto: "Alguien del aliado invitado al panel", ok: a.personas > 0, requerido: false },
  ];
}

export const listoParaPublicar = (a: EstadoAlta) => pasosAlta(a).every((p) => p.ok || !p.requerido);
