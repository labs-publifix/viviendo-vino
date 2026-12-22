// Resultado público del Quiz IA por plan: lo que ve el navegador y el enlace compartible. Se arma en el servidor con
// lo que decidió el código (plan.ts), los textos (IA o prearmados) y los datos de hoy de la tienda (precio, foto,
// existencias, envío). No incluye lo que escribió la persona.

import { pistaDe, type Pista } from "../audio/pista.ts";
import type { EnvioPublico } from "../envio/repo.ts";
import { TARIFA_ESTANDAR } from "../envio/rules.ts";
import { formatMXN } from "../money.ts";
import type { Familia, QuizWine } from "./engine.ts";
import { opcionesCompra, botellasPara, razones, type AvisoPlan, type Extra, type OpcionCompra, type Plan, type Recomendacion, type RespuestasPlan, type RolVino } from "./plan.ts";
import type { TextoPlan } from "./plan-schema.ts";

export type SesionPlan = {
  id: string;
  respuestas: RespuestasPlan;
  extra: Extra;
  recomendacion: Recomendacion;
  texto: TextoPlan | null;
};
export type VinoTienda = {
  slug: string;
  name: string;
  priceCents: number;
  compareAtCents?: number | null;
  imageUrl: string | null;
  available: boolean;
  stock: number | null;
  /** Selección (id del aliado) y su alias. */
  group: string;
  selectionName: string;
  description: string;
  audio?: { url: string; segundos: number; picos: number[] } | null;
};

export type VinoResultado = {
  slug: string;
  rol: RolVino;
  papel: string;
  nombre: string;
  seleccion: string;
  precioCentavos: number;
  precioAntesCentavos: number | null;
  imagen: string | null;
  disponible: boolean;
  stock: number | null;
  motivo: string;
};
export type ResultadoPlan = {
  id: string;
  plan: Plan;
  titular: string;
  perfil: { id: string; nombre: string; frase: string };
  principal: VinoResultado;
  razones: string[];
  pista: Pista | null;
  opciones: OpcionCompra[];
  /** Cuántas botellas vienen marcadas: 1, o las de su reunión si dijo cuántos serán. */
  sugeridas: number;
  alternativas: VinoResultado[];
  avisos: string[];
  /** Falta el texto de la IA: el navegador lo pide después y mientras muestra el prearmado. */
  faltaTexto: boolean;
};

const TITULAR: Record<Plan, string> = {
  cena: "Para tu cena en casa",
  amigos: "Para tu reunión",
  pareja: "Para su noche",
  regalo: "Para regalar",
  celebrar: "Para celebrar",
  descubrir: "Para descubrir algo nuevo",
};
const PAPEL: Record<RolVino, string> = { principal: "Tu vino", segura: "Otra que va con tu plan", distinta: "Para salir de lo conocido", pedida: "Lo que pediste, desde" };
const FAMILIA: Record<Familia, { plural: string; articulo: string }> = {
  tinto: { plural: "tintos", articulo: "Los tintos" },
  blanco: { plural: "blancos y rosados", articulo: "Los blancos y rosados" },
  espumoso: { plural: "burbujas", articulo: "Las burbujas" },
};

export function avisoPlan(a: AvisoPlan): string {
  switch (a.tipo) {
    case "precio":
      return `${FAMILIA[a.familia].articulo} empiezan en ${formatMXN(a.desdeCentavos)}, más de lo que querías gastar. Elegimos lo que mejor va dentro de tu precio.`;
    case "cuesta_menos":
      return `En ese rango de precio no tenemos ${FAMILIA[a.familia].plural}. Este cuesta menos y va con tu plan.`;
    case "plato":
      return "Con ese color y ese precio no tenemos uno pensado para tu comida. Este es el más cercano a lo que te gusta.";
    case "dulce":
      return "No tenemos vinos dulces. Elegimos entre los que tienen más fruta y menos acidez, que es lo más cercano.";
  }
}

/** Los textos sin IA: uno por vino, de quiz/config/textos.json o de la descripción de la tienda. */
export function textoPrearmado(slug: string, rol: RolVino, textos: Record<string, { motivo: string; reto: string }>, descripcion: string): string {
  const t = textos[slug];
  if (t) return rol === "distinta" ? t.reto : t.motivo;
  return descripcion.length > 220 ? `${descripcion.slice(0, 217).trimEnd()}…` : descripcion;
}

export function armarResultado(
  s: SesionPlan,
  ctx: {
    vinos: readonly QuizWine[];
    tienda: Map<string, VinoTienda>;
    envio: EnvioPublico;
    perfiles: readonly { id: string; nombre: string; frase: string }[];
    textos: Record<string, { motivo: string; reto: string }>;
  },
): ResultadoPlan | null {
  const motivos = new Map((s.texto?.vinos ?? []).map((v) => [v.slug, v.motivo]));
  // Un vino que ya no está en la tienda no se muestra (enlaces viejos).
  const vinos = s.recomendacion.vinos.flatMap((v): VinoResultado[] => {
    const w = ctx.tienda.get(v.slug);
    if (!w) return [];
    return [{
      slug: w.slug,
      rol: v.rol,
      papel: v.rol === "pedida" ? `${PAPEL.pedida} ${formatMXN(w.priceCents)}` : PAPEL[v.rol],
      nombre: w.name,
      seleccion: w.selectionName,
      precioCentavos: w.priceCents,
      precioAntesCentavos: w.compareAtCents ?? null,
      imagen: w.imageUrl,
      disponible: w.available,
      stock: w.stock,
      motivo: motivos.get(w.slug) ?? textoPrearmado(w.slug, v.rol, ctx.textos, w.description),
    }];
  });
  const principal = vinos[0];
  if (!principal) return null;
  const w = ctx.tienda.get(principal.slug)!;
  const perfil = ctx.perfiles.find((p) => p.id === s.recomendacion.perfil) ?? ctx.perfiles[0];
  const quiz = ctx.vinos.find((x) => x.slug === principal.slug);
  const tabla = ctx.envio.tablas[w.group];
  const limite = Math.min(ctx.envio.maxBotellas, w.stock ?? Infinity);
  const opciones = principal.disponible ? opcionesCompra(w.priceCents, { umbralCentavos: ctx.envio.umbralCentavos, tabla: tabla?.length ? tabla : TARIFA_ESTANDAR }, limite, s.extra.personas) : [];
  const deseadas = s.extra.personas ? botellasPara(s.extra.personas) : 1;
  return {
    id: s.id,
    plan: s.respuestas.plan,
    titular: TITULAR[s.respuestas.plan],
    perfil: { id: perfil.id, nombre: perfil.nombre, frase: perfil.frase },
    principal,
    razones: quiz ? razones(quiz, s.respuestas, s.extra) : [],
    pista: pistaDe({ slug: w.slug, name: w.name, imageUrl: w.imageUrl, audio: w.audio ?? null }),
    opciones,
    sugeridas: opciones.some((o) => o.botellas === deseadas) ? deseadas : (opciones[0]?.botellas ?? 1),
    alternativas: vinos.slice(1),
    avisos: s.recomendacion.avisos.map(avisoPlan),
    faltaTexto: s.texto === null,
  };
}
