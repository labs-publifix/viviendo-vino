// Métricas de la voz de Rafa (Panel › La voz de Rafa): el cálculo, sin base de datos, para probarlo solo.
// Una "escucha" es cada play de un vino. Sus momentos: inicio (con su origen), p25, p50, p75, completo y carrito.

export type EventoVoz = { escucha_id: string; oyente_id: string; producto_slug: string; tipo: string; origen: string | null; created_at: string };

export type VinoVoz = { slug: string; nombre: string; escuchas: number; mitad: number; completas: number; carrito: number };

export type ResumenVoz = {
  escuchas: number;
  oyentes: number;
  /** Escuchas que llegaron al menos a la mitad y que terminaron. */
  mitad: number;
  completas: number;
  /** Escuchas tras las que ese vino se agregó al carrito en la misma visita. */
  carrito: number;
  embudo: { key: string; label: string; value: number }[];
  origenes: { key: string; label: string; value: number }[];
  vinos: VinoVoz[];
  /** Fechas de inicio de cada escucha (para la serie por día). */
  inicios: string[];
};

export const ORIGEN_LABEL: Record<string, string> = {
  tarjeta: "Tarjeta del vino (catálogo, portada…)",
  foto: "Foto de la ficha",
  ficha: "Reproductor de la ficha",
  reproductor: "Barra fija de abajo",
  sistema: "Controles del teléfono",
  blog: "Artículo del blog",
  quiz: "Resultado del Quiz IA",
};

export const pct = (a: number, b: number) => (b > 0 ? Math.round((100 * a) / b) : 0);

/**
 * Junta los eventos por escucha. Cuenta solo las escuchas que empezaron en el periodo (las que tienen "inicio"), y un
 * hito implica los anteriores (si terminó, también pasó por la mitad aunque se haya perdido ese aviso).
 */
export function resumirVoz(eventos: readonly EventoVoz[], nombres: ReadonlyMap<string, string>): ResumenVoz {
  type E = { slug: string; oyente: string; origen: string | null; at: string; tipos: Set<string> };
  const por = new Map<string, E>();
  for (const e of eventos) {
    const x = por.get(e.escucha_id) ?? { slug: e.producto_slug, oyente: e.oyente_id, origen: null, at: "", tipos: new Set<string>() };
    x.tipos.add(e.tipo);
    if (e.tipo === "inicio") {
      x.origen = e.origen;
      x.at = e.created_at;
    }
    por.set(e.escucha_id, x);
  }
  const lista = [...por.values()].filter((x) => x.tipos.has("inicio"));
  const llego = (x: E, nivel: number) => {
    const orden = ["p25", "p50", "p75", "completo"];
    return orden.slice(nivel).some((t) => x.tipos.has(t));
  };
  const escuchas = lista.length;
  const p25 = lista.filter((x) => llego(x, 0)).length;
  const mitad = lista.filter((x) => llego(x, 1)).length;
  const p75 = lista.filter((x) => llego(x, 2)).length;
  const completas = lista.filter((x) => llego(x, 3)).length;
  const carrito = lista.filter((x) => x.tipos.has("carrito")).length;

  const origenes = new Map<string, number>();
  for (const x of lista) origenes.set(x.origen ?? "otro", (origenes.get(x.origen ?? "otro") ?? 0) + 1);

  const vinos = new Map<string, VinoVoz>();
  for (const x of lista) {
    const v = vinos.get(x.slug) ?? { slug: x.slug, nombre: nombres.get(x.slug) ?? x.slug, escuchas: 0, mitad: 0, completas: 0, carrito: 0 };
    v.escuchas++;
    if (llego(x, 1)) v.mitad++;
    if (llego(x, 3)) v.completas++;
    if (x.tipos.has("carrito")) v.carrito++;
    vinos.set(x.slug, v);
  }

  return {
    escuchas,
    oyentes: new Set(lista.map((x) => x.oyente)).size,
    mitad,
    completas,
    carrito,
    embudo: [
      { key: "inicio", label: "Le dieron play", value: escuchas },
      { key: "p25", label: "Escucharon una cuarta parte", value: p25 },
      { key: "p50", label: "Llegaron a la mitad", value: mitad },
      { key: "p75", label: "Llegaron a tres cuartos", value: p75 },
      { key: "completo", label: "Lo escucharon completo", value: completas },
    ],
    origenes: [...origenes.entries()].map(([key, value]) => ({ key, label: ORIGEN_LABEL[key] ?? "Otro", value })).sort((a, b) => b.value - a.value),
    vinos: [...vinos.values()].sort((a, b) => b.escuchas - a.escuchas || a.nombre.localeCompare(b.nombre, "es")),
    inicios: lista.map((x) => x.at),
  };
}
