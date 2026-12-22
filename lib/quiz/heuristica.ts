// "Cuéntalo con tus palabras" sin IA: palabras clave → respuestas. Se usa cuando la IA no contesta a tiempo o no está
// configurada, para que lo que escribió la persona nunca se pierda. Puro (tests/quiz-plan.test.mjs).

import { rangoDe, type Antojo, type Estilo, type Extra, type Mesa, type Plan, type Plato, type RespuestasPlan } from "./plan.ts";

const limpio = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const primero = <T,>(t: string, reglas: [RegExp, T][]): T | null => reglas.find(([re]) => re.test(t))?.[1] ?? null;

const PLANES: [RegExp, Plan][] = [
  [/\b(regal\w*|obsequi\w*)\b/, "regalo"],
  [/\b(cumple\w*|aniversario|celebr\w*|brind\w*|boda|graduacion|ano nuevo|fin de ano|navidad|nochebuena|festej\w*)\b/, "celebrar"],
  [/\b(novi[oa]|espos[oa]|mi pareja|en pareja|cita|romantic\w*|san valentin)\b/, "pareja"],
  [/\b(amig[oa]s?|reunion|fiesta|parrillada|asado|carne asada|suegr[oa]s?|familia|invitad[oa]s?|compadres?|vienen|viene)\b/, "amigos"],
  [/\b(probar algo|algo nuevo|algo distinto|algo diferente|descubrir|conocer)\b/, "descubrir"],
  [/\b(cena|cenar|comida|comer|cocin\w*)\b/, "cena"],
];
const PLATOS: [RegExp, { mesa: Mesa | null; plato: Plato }][] = [
  [/\b(mole|picante|picoso|enchilad\w*|chiles?|salsas?|tacos?|pozole|thai|curry|pibil|adob\w*)\b/, { mesa: "picante", plato: "picante" }],
  [/\b(carne|corte|cortes|res|parrillada|asado|arrachera|rib ?eye|cordero|borrego|hamburgues\w*|barbacoa)\b/, { mesa: "carne", plato: "carnes_rojas" }],
  [/\b(pasta|pizza|lasan\w*|espagueti|spaghetti|ravioles?|risotto)\b/, { mesa: "pasta", plato: "pastas_pizza" }],
  [/\b(pescados?|mariscos?|camaron\w*|salmon|atun|sushi|ceviche|pulpo|ostion\w*|bacalao)\b/, { mesa: "pescado", plato: "pescados_mariscos" }],
  [/\b(quesos?|botanas?|carnes frias|tabla|jamon|charcuteria|tapas)\b/, { mesa: "botana", plato: "quesos_botanas" }],
  [/\b(pollo|pavo|cerdo|puerco|lomo|pierna)\b/, { mesa: null, plato: "aves_cerdo" }],
  [/\b(ensaladas?|verduras?|vegetarian\w*|vegan\w*)\b/, { mesa: null, plato: "vegetariano" }],
  [/\b(postres?|pastel|chocolate)\b/, { mesa: null, plato: "postres" }],
];
const ANTOJOS: [RegExp, Antojo][] = [
  [/\b(espumos\w*|burbujas|prosecco|champan\w*|champagne)\b/, "burbujas"],
  [/\b(blanco|rosado|rose)\b/, "blanco"],
  [/\btinto\b/, "tinto"],
];
const ESTILOS: [RegExp, Estilo][] = [
  [/\b(ligero|ligerito|suave|suavecito|fresco|facil de tomar)\b/, "ligero"],
  [/\b(intenso|fuerte|con cuerpo|potente|robusto)\b/, "intenso"],
  [/\b(equilibrado|ni muy)\b/, "equilibrado"],
];
const NUMEROS: Record<string, number> = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15, veinte: 20 };

export function interpretarSinIa(texto: string): { respuestas: Partial<RespuestasPlan>; extra: Extra } {
  const t = limpio(texto);
  const r: Partial<RespuestasPlan> = {};
  const extra: Extra = {};
  const plan = primero(t, PLANES);
  if (plan) r.plan = plan;
  const plato = primero(t, PLATOS);
  if (plato) {
    r.mesa = plato.mesa ?? "nose";
    extra.plato = plato.plato;
  }
  const antojo = primero(t, ANTOJOS);
  if (antojo) r.antojo = antojo;
  const estilo = primero(t, ESTILOS);
  if (estilo) r.estilo = estilo;

  const p = t.match(/\b(\d{1,3}|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|quince|veinte)\s+(personas|amig[oa]s|invitad[oa]s|comensales|adultos)\b/) ?? t.match(/\b(?:somos|seremos|vamos a ser|para)\s+(\d{1,2}|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|quince|veinte)\b(?!\s*(?:pesos|mxn|botellas?))/);
  const personas = p ? (NUMEROS[p[1]] ?? Number(p[1])) : null;
  if (personas && personas >= 1 && personas <= 100) extra.personas = personas;

  // Un monto solo cuenta con $ o "pesos", o detrás de "hasta", "máximo", "no más de", "menos de".
  const m = t.match(/\$\s?(\d[\d,]*)/) ?? t.match(/\b(\d[\d,]*)\s*(?:pesos|mxn)\b/) ?? t.match(/\b(?:hasta|maximo|no mas de|menos de)\s+(\d{3}[\d,]*)\b/);
  const monto = m ? Number(m[1].replace(/,/g, "")) : null;
  if (monto && monto >= 50 && monto <= 100_000) {
    extra.topeCentavos = monto * 100;
    r.precio = rangoDe(monto * 100);
  }
  return { respuestas: r, extra };
}
