// Quiz IA "¿Qué vino va con tu plan?" (22 dic 2026): de 4 o 5 toques a un vino, desde 1 botella. Reemplaza las 8
// preguntas y la caja de 6. Aquí vive todo lo que decide el código: las preguntas, el vino principal, sus dos
// alternativas, los avisos y cuántas botellas conviene llevar con el envío a la vista. La IA no elige vinos.
// Puro y determinista: se usa igual en el navegador, el servidor y las pruebas (tests/quiz-plan.test.mjs).

import { escalon, type Tarifa } from "../envio/rules.ts";
import { affinity, assignProfile, type Ejes, type Familia, type PerfilConfig, type QuizWine } from "./engine.ts";

// ---------- Preguntas ----------

export const PLANES = ["cena", "amigos", "pareja", "regalo", "celebrar", "descubrir"] as const;
export const MESAS = ["carne", "pasta", "pescado", "botana", "picante", "nose"] as const;
export const ANTOJOS = ["tinto", "blanco", "burbujas", "sorpresa"] as const;
export const ESTILOS = ["ligero", "equilibrado", "intenso", "nose"] as const;
export const PRECIOS = ["hasta-450", "450-700", "mas-700", "igual"] as const;
export const PLATOS = ["pescados_mariscos", "aves_cerdo", "carnes_rojas", "pastas_pizza", "quesos_botanas", "picante", "vegetariano", "postres"] as const;

export type Plan = (typeof PLANES)[number];
export type Mesa = (typeof MESAS)[number];
export type Antojo = (typeof ANTOJOS)[number];
export type Estilo = (typeof ESTILOS)[number];
export type Precio = (typeof PRECIOS)[number];
export type Plato = (typeof PLATOS)[number];

/** Gustos finos, opcionales, después de ver el resultado. */
export type Afinar = { cafe?: "fuerte" | "leche" | "azucar" | "no"; limonada?: "acida" | "equilibrada" | "dulce"; aroma?: "frutas_rojas" | "fruta_hueso" | "citricos_hierbas" | "especias_chocolate" | "flores" };
export type RespuestasPlan = { plan: Plan; mesa: Mesa; antojo: Antojo; estilo: Estilo; precio: Precio; afinar?: Afinar };
/** Lo que salió de "Cuéntalo con tus palabras" y no cabe en las preguntas. */
export type Extra = { plato?: Plato | null; personas?: number | null; topeCentavos?: number | null };

export type PasoId = "plan" | "mesa" | "antojo" | "estilo" | "precio";
export type OpcionPlan = { id: string; texto: string; detalle?: string };
export type Paso = { id: PasoId; titulo: string; opciones: OpcionPlan[] };

const PASO_PLAN: Paso = {
  id: "plan",
  titulo: "¿Qué vino va con tu plan?",
  opciones: [
    { id: "cena", texto: "Cena en casa" },
    { id: "amigos", texto: "Reunión con amigos" },
    { id: "pareja", texto: "Noche en pareja" },
    { id: "regalo", texto: "Un regalo" },
    { id: "celebrar", texto: "Celebrar" },
    { id: "descubrir", texto: "Descubrir algo nuevo" },
  ],
};

const pasoPrecio: Paso = {
  id: "precio",
  titulo: "¿Cuánto quieres gastar por botella?",
  opciones: [
    { id: "hasta-450", texto: "Hasta $450" },
    { id: "450-700", texto: "De $450 a $700" },
    { id: "mas-700", texto: "Más de $700" },
    { id: "igual", texto: "Me da igual" },
  ],
};

/** Los pasos según el plan. Un regalo no pregunta por la mesa: pregunta por la otra persona. */
export function pasosDe(plan: Plan | undefined): Paso[] {
  const regalo = plan === "regalo";
  const antojo: Paso = {
    id: "antojo",
    titulo: regalo ? "¿Qué suele tomar esa persona?" : "¿Qué se te antoja?",
    opciones: [
      { id: "tinto", texto: "Tinto" },
      { id: "blanco", texto: "Blanco o rosado" },
      { id: "burbujas", texto: "Burbujas" },
      { id: "sorpresa", texto: regalo ? "No lo sé" : "Sorpréndeme" },
    ],
  };
  const estilo: Paso = {
    id: "estilo",
    titulo: regalo ? "¿Cómo le gustan los sabores?" : "¿Cómo te gusta?",
    opciones: [
      { id: "ligero", texto: "Ligero y fresco", detalle: "Se toma fácil" },
      { id: "equilibrado", texto: "Equilibrado", detalle: "Ni muy ligero ni muy fuerte" },
      { id: "intenso", texto: "Intenso", detalle: "Con cuerpo y mucho sabor" },
      ...(regalo ? [{ id: "nose", texto: "No lo sé" }] : []),
    ],
  };
  const mesa: Paso = {
    id: "mesa",
    titulo: "¿Qué habrá en la mesa?",
    opciones: [
      { id: "carne", texto: "Carne" },
      { id: "pasta", texto: "Pasta o pizza" },
      { id: "pescado", texto: "Pescado o mariscos" },
      { id: "botana", texto: "Quesos y botana" },
      { id: "picante", texto: "Algo picante" },
      { id: "nose", texto: "Aún no sé" },
    ],
  };
  return regalo ? [PASO_PLAN, antojo, estilo, pasoPrecio] : [PASO_PLAN, mesa, antojo, estilo, pasoPrecio];
}

/** Completa lo que no se preguntó (la mesa de un regalo); null si falta alguna respuesta. */
export function completas(r: Partial<RespuestasPlan>): RespuestasPlan | null {
  if (!r.plan) return null;
  const mesa = r.plan === "regalo" ? "nose" : r.mesa;
  if (!mesa || !r.antojo || !r.estilo || !r.precio) return null;
  return { plan: r.plan, mesa, antojo: r.antojo, estilo: r.estilo, precio: r.precio, ...(r.afinar ? { afinar: r.afinar } : {}) };
}

/** Rango de precio (por botella) que contiene un tope en centavos. */
export const rangoDe = (centavos: number): Precio => (centavos <= 45_000 ? "hasta-450" : centavos <= 70_000 ? "450-700" : "mas-700");

// ---------- Recomendación ----------

const RANGO: Record<Precio, { min: number; max: number }> = {
  "hasta-450": { min: 0, max: 45_000 },
  "450-700": { min: 45_000, max: 70_000 },
  "mas-700": { min: 70_001, max: Infinity },
  igual: { min: 0, max: Infinity },
};
const FAMILIA: Record<Exclude<Antojo, "sorpresa">, Familia> = { tinto: "tinto", blanco: "blanco", burbujas: "espumoso" };
const PLATO: Record<Exclude<Mesa, "nose">, Plato> = { carne: "carnes_rojas", pasta: "pastas_pizza", pescado: "pescados_mariscos", botana: "quesos_botanas", picante: "picante" };
const ESTILO: Record<Estilo, Ejes> = {
  ligero: { cuerpo: 2, acidez: 3.5, tanino: 2, dulzor: 1.5, intensidad: 2.5 },
  equilibrado: { cuerpo: 3, acidez: 3, tanino: 3, dulzor: 1.5, intensidad: 3 },
  intenso: { cuerpo: 4.5, acidez: 3, tanino: 3.5, dulzor: 1.5, intensidad: 4.5 },
  nose: { cuerpo: 3, acidez: 3, tanino: 3, dulzor: 1.5, intensidad: 3 },
};
const OCASION: Record<Plan, string> = { cena: "diario", amigos: "amigos", pareja: "pareja", regalo: "regalo", celebrar: "regalo", descubrir: "explorar" };
const ROL: Partial<Record<Plan, QuizWine["rol"]>> = { cena: "basico", regalo: "especial", celebrar: "especial", descubrir: "descubrimiento" };

/** El plato es lo que más pesa después del gusto: es lo que la persona va a tener enfrente. */
const BONO_PLATO = 0.14;
const BONO_OCASION = 0.03;
const BONO_ROL = 0.04;
const BONO_AROMA = 0.05;
/** Celebrar sin color elegido: las burbujas van primero. */
const BONO_BRINDIS = 0.22;
/** "Me da igual" no es un cheque en blanco: fuera de un regalo o una celebración, una botella cara no va de principal. */
const CARA_CENTAVOS = 100_000;
const CASTIGO_CARA = 0.15;
const DULZOR_DULCE = 2.4;

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Perfil numérico: el estilo elegido, movido por los gustos finos si los contestó. */
export function vectorDe(r: RespuestasPlan): Ejes {
  const v = { ...ESTILO[r.estilo] };
  const mezcla = (eje: keyof Ejes, valor: number) => (v[eje] = Math.round(((v[eje] + valor) / 2) * 100) / 100);
  const a = r.afinar ?? {};
  if (a.cafe === "fuerte") { mezcla("tanino", 4.5); mezcla("intensidad", 4.5); }
  if (a.cafe === "leche") { mezcla("tanino", 2.5); mezcla("cuerpo", 3.5); }
  if (a.cafe === "azucar") { mezcla("tanino", 2); mezcla("dulzor", 3); }
  if (a.limonada === "acida") { mezcla("acidez", 5); mezcla("dulzor", 1); }
  if (a.limonada === "dulce") { mezcla("acidez", 2); mezcla("dulzor", 3.5); }
  return v;
}

export type RolVino = "principal" | "segura" | "distinta" | "pedida";
export type AvisoPlan =
  /** Nada de lo que pidió cabe en su precio: se recomienda otra familia y se muestra la más accesible de la suya. */
  | { tipo: "precio"; familia: Familia; desdeCentavos: number }
  /** Pidió gastar más de lo que cuesta esa familia. */
  | { tipo: "cuesta_menos"; familia: Familia }
  | { tipo: "plato" }
  | { tipo: "dulce" };
export type Recomendacion = { perfil: string; vector: Ejes; vinos: { slug: string; rol: RolVino }[]; avisos: AvisoPlan[] };

type Puntuado = { w: QuizWine; s: number };
const orden = (a: Puntuado, b: Puntuado) => b.s - a.s || a.w.priceCents - b.w.priceCents || a.w.slug.localeCompare(b.w.slug);
const distancia = (a: Ejes, b: Ejes) => (Math.abs(a.cuerpo - b.cuerpo) + Math.abs(a.acidez - b.acidez) + Math.abs(a.intensidad - b.intensidad)) / 12;

/** Respuestas + catálogo → un vino principal y hasta dos alternativas. null si no hay ningún vino con existencias. */
export function recomendar(r: RespuestasPlan, extra: Extra, vinos: readonly QuizWine[], perfiles: PerfilConfig[]): Recomendacion | null {
  const disponibles = vinos.filter((w) => w.available && w.priceCents > 0);
  if (!disponibles.length) return null;
  const v = vectorDe(r);
  const pedida = r.antojo === "sorpresa" ? null : FAMILIA[r.antojo];
  const plato = extra.plato ?? (r.mesa === "nose" ? null : PLATO[r.mesa]);
  const { min } = RANGO[r.precio];
  // "No más de $1,000" dicho con palabras acota el rango elegido.
  const max = Math.min(RANGO[r.precio].max, extra.topeCentavos ?? Infinity);
  const avisos: AvisoPlan[] = [];

  const puntaje = (w: QuizWine) => {
    let s = affinity(v, w);
    if (plato && w.platos.includes(plato)) s += BONO_PLATO;
    if (w.ocasiones.includes(OCASION[r.plan])) s += BONO_OCASION;
    if (ROL[r.plan] === w.rol) s += BONO_ROL;
    if (r.afinar?.aroma && w.aromas.includes(r.afinar.aroma)) s += BONO_AROMA;
    if (!pedida && r.plan === "celebrar" && w.familia === "espumoso") s += BONO_BRINDIS;
    if (r.precio === "igual" && r.plan !== "regalo" && r.plan !== "celebrar" && w.priceCents > CARA_CENTAVOS) s -= CASTIGO_CARA;
    return r4(s);
  };
  const lista = (ws: QuizWine[]): Puntuado[] => ws.map((w) => ({ w, s: puntaje(w) })).sort(orden);

  // El precio tope nunca se rebasa en lo que se recomienda; el mínimo es una preferencia.
  const deFamilia = pedida ? disponibles.filter((w) => w.familia === pedida) : disponibles;
  let candidatos = lista(deFamilia.filter((w) => w.priceCents >= min && w.priceCents <= max));
  let extraPedida: QuizWine | null = null;
  if (!candidatos.length) {
    const caben = deFamilia.filter((w) => w.priceCents <= max);
    if (caben.length) {
      // Quería gastar más de lo que cuesta esa familia: los de mayor precio primero no aportan; manda el puntaje.
      candidatos = lista(caben);
      if (pedida) avisos.push({ tipo: "cuesta_menos", familia: pedida });
    } else {
      const masBarata = [...deFamilia].sort((a, b) => a.priceCents - b.priceCents || a.slug.localeCompare(b.slug))[0];
      const otros = disponibles.filter((w) => w.priceCents <= max);
      if (otros.length) {
        candidatos = lista(otros);
        if (masBarata && pedida) {
          extraPedida = masBarata;
          avisos.push({ tipo: "precio", familia: pedida, desdeCentavos: masBarata.priceCents });
        }
      } else {
        // Nada del catálogo cabe en el tope: lo más accesible.
        const barato = [...disponibles].sort((a, b) => a.priceCents - b.priceCents || a.slug.localeCompare(b.slug))[0];
        candidatos = [{ w: barato, s: 0 }];
        avisos.push({ tipo: "precio", familia: pedida ?? barato.familia, desdeCentavos: barato.priceCents });
      }
    }
  }

  // Si hay un vino que va con la mesa, el principal es uno de esos.
  const conPlato = plato ? candidatos.filter((x) => x.w.platos.includes(plato)) : [];
  const principal = (conPlato[0] ?? candidatos[0]).w;
  const vinosRec: Recomendacion["vinos"] = [{ slug: principal.slug, rol: "principal" }];
  const usados = new Set([principal.slug]);
  if (plato && !principal.platos.includes(plato)) avisos.push({ tipo: "plato" });

  // De dónde salen las alternativas: su familia y precio; si no alcanzan, lo que quepa en el precio.
  const dentro = lista(disponibles.filter((w) => w.priceCents <= max));
  const pool = [...candidatos, ...dentro.filter((x) => !candidatos.some((c) => c.w.slug === x.w.slug))];
  const libres = (xs: Puntuado[]) => xs.filter((x) => !usados.has(x.w.slug));

  // "La segura": la que sigue en gusto, de preferencia una etiqueta fácil de querer.
  const segura = libres(candidatos).map((x) => ({ w: x.w, s: r4(x.s + (x.w.rol === "basico" ? 0.05 : 0)) })).sort(orden)[0] ?? libres(pool)[0];
  if (segura) {
    vinosRec.push({ slug: segura.w.slug, rol: "segura" });
    usados.add(segura.w.slug);
  }
  if (extraPedida) {
    if (!usados.has(extraPedida.slug)) vinosRec.push({ slug: extraPedida.slug, rol: "pedida" });
  } else {
    // "Para salir de lo conocido": distinta de la principal, pero que siga yendo con la mesa.
    const base = libres(candidatos).length ? libres(candidatos) : libres(pool);
    const distinta = base.map((x) => ({ w: x.w, s: r4(x.s + 0.4 * distancia(x.w.perfil, principal.perfil) + (x.w.rol === "descubrimiento" ? 0.05 : 0)) })).sort(orden)[0];
    if (distinta) vinosRec.push({ slug: distinta.w.slug, rol: "distinta" });
  }

  if (v.dulzor >= DULZOR_DULCE) avisos.push({ tipo: "dulce" });
  const aromas = r.afinar?.aroma ? [r.afinar.aroma] : [];
  return { perfil: assignProfile(v, [principal.familia], aromas, perfiles).id, vector: v, vinos: vinosRec, avisos };
}

// ---------- Por qué este vino (hechos, sin IA) ----------

const TEXTO_PLATO: Record<Plato, string> = {
  carnes_rojas: "Va con carne",
  pastas_pizza: "Va con pasta y pizza",
  pescados_mariscos: "Va con pescado y mariscos",
  quesos_botanas: "Va con quesos y botana",
  picante: "Va con comida picante",
  aves_cerdo: "Va con pollo y cerdo",
  vegetariano: "Va con verduras y ensaladas",
  postres: "Va con postres",
};
const cuerpoTxt = (n: number) => (n <= 2 ? "Ligero" : n === 3 ? "Cuerpo medio" : "Con cuerpo");

/** Dos o tres razones cortas que se pueden comprobar en la ficha del vino. */
export function razones(w: QuizWine, r: RespuestasPlan, extra: Extra): string[] {
  const plato = extra.plato ?? (r.mesa === "nose" ? null : PLATO[r.mesa]);
  return [
    plato && w.platos.includes(plato) ? TEXTO_PLATO[plato] : null,
    cuerpoTxt(w.perfil.cuerpo),
    w.perfil.acidez >= 4 ? "Fresco" : w.perfil.intensidad >= 4 ? "Aroma intenso" : null,
  ].filter((x): x is string => x !== null);
}

// ---------- Cuántas llevar, con el envío a la vista ----------

export type OpcionCompra = { botellas: number; vinoCentavos: number; envioCentavos: number; totalCentavos: number; nota: string | null };

/** Botellas para una reunión: unas 2 copas y media por persona, 5 copas por botella (la guía del blog). */
export const botellasPara = (personas: number) => Math.max(1, Math.ceil(personas / 2));

const pesos = (c: number) => `$${(c / 100).toLocaleString("es-MX", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/**
 * Opciones de compra de un vino: 1 botella, 2, y las que hacen falta para el envío gratis de su selección. Si la persona
 * dijo cuántos serán, también esa cantidad. Con la tabla y el umbral vigentes; lo que cobra el carrito es la misma regla.
 */
export function opcionesCompra(
  precioCentavos: number,
  envio: { umbralCentavos: number; tabla: readonly Tarifa[] },
  limite: number,
  personas?: number | null,
): OpcionCompra[] {
  const costo = (n: number) => (n * precioCentavos >= envio.umbralCentavos ? 0 : (escalon(n, envio.tabla)?.cobroCentavos ?? null));
  const gratisDesde = Math.max(1, Math.ceil(envio.umbralCentavos / precioCentavos));
  const sugeridas = personas ? botellasPara(personas) : null;
  const cantidades = [...new Set([1, 2, gratisDesde, ...(sugeridas ? [sugeridas] : [])])].filter((n) => n <= limite).sort((a, b) => a - b);
  const total = (n: number) => { const e = costo(n); return e === null ? null : n * precioCentavos + e; };
  return cantidades.flatMap((n) => {
    const e = costo(n);
    if (e === null) return [];
    let nota: string | null = null;
    if (n === gratisDesde && n > 1) {
      const antes = total(n - 1);
      const dif = antes === null ? null : n * precioCentavos - antes;
      nota = dif === null || dif > precioCentavos / 2 ? "Envío gratis" : dif <= 0 ? `Envío gratis: pagas menos que por ${n - 1}` : `Envío gratis: ${pesos(dif)} más que por ${n - 1}`;
    } else if (n === 2 && e > 0 && costo(1) === e) nota = "La segunda no suma envío";
    if (n === sugeridas) nota = nota ? `${nota} · para ${personas} personas` : `Calculadas para ${personas} personas`;
    return [{ botellas: n, vinoCentavos: n * precioCentavos, envioCentavos: e, totalCentavos: n * precioCentavos + e, nota }];
  });
}
