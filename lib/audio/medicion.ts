// Métricas de la voz de Rafa en el navegador (16 dic 2026). Quien escucha lleva un identificador al azar
// (localStorage) y cada escucha otro. Se avisa cuándo empieza, cuándo pasa del 25, 50 y 75 %, cuándo termina y si
// después, en la misma visita, agrega ese vino al carrito. Los avisos salen sin esperar respuesta y nunca afectan el
// audio ni la compra. Solo para el navegador.

export type MomentoVoz = "inicio" | "p25" | "p50" | "p75" | "completo" | "carrito";
type OrigenVoz = "tarjeta" | "foto" | "ficha" | "reproductor" | "sistema" | "blog" | "quiz";

const KEY_OYENTE = "vv_oyente_id";
const KEY_ESCUCHAS = "vv_voz_escuchas";

const nuevoId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null);

function oyenteId(): string | null {
  try {
    let id = window.localStorage.getItem(KEY_OYENTE);
    if (!id) {
      id = nuevoId();
      if (id) window.localStorage.setItem(KEY_OYENTE, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Las escuchas de esta visita (vino → su última escucha), para saber si agregó al carrito un vino que escuchó. */
function leerEscuchas(): Record<string, string> {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY_ESCUCHAS) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}
function guardarEscucha(vino: string, escucha: string) {
  try {
    window.sessionStorage.setItem(KEY_ESCUCHAS, JSON.stringify({ ...leerEscuchas(), [vino]: escucha }));
  } catch {
    /* sin almacenamiento: no se puede ligar al carrito */
  }
}

const enviados = new Set<string>();

function avisar(escucha: string, vino: string, tipo: MomentoVoz, origen?: OrigenVoz) {
  const oyente = oyenteId();
  if (!oyente || enviados.has(`${escucha}:${tipo}`)) return;
  enviados.add(`${escucha}:${tipo}`);
  void fetch("/api/voz/evento", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ escucha, oyente, vino, tipo, ...(origen ? { origen } : {}) }),
    keepalive: true,
  }).catch(() => {});
}

/** Una escucha nueva de un vino. Devuelve su identificador (null si el navegador no puede medir). */
export function empezarEscucha(vino: string, origen: OrigenVoz): string | null {
  const escucha = nuevoId();
  if (!escucha) return null;
  guardarEscucha(vino, escucha);
  avisar(escucha, vino, "inicio", origen);
  return escucha;
}

/** Qué hitos alcanza una escucha con la parte escuchada (0 a 1). */
export function hitosDe(fraccion: number): MomentoVoz[] {
  const out: MomentoVoz[] = [];
  if (fraccion >= 0.25) out.push("p25");
  if (fraccion >= 0.5) out.push("p50");
  if (fraccion >= 0.75) out.push("p75");
  if (fraccion >= 0.95) out.push("completo");
  return out;
}

/** Avisa los hitos que la escucha ya alcanzó (cada uno una sola vez). */
export function avanceEscucha(escucha: string | null, vino: string, fraccion: number) {
  if (!escucha) return;
  for (const h of hitosDe(fraccion)) avisar(escucha, vino, h);
}

/** Se agregaron estos vinos al carrito: cuenta los que se escucharon antes en esta visita. */
export function carritoTrasEscuchar(vinos: readonly string[]) {
  if (typeof window === "undefined") return;
  const escuchas = leerEscuchas();
  for (const v of vinos) if (escuchas[v]) avisar(escuchas[v], v, "carrito");
}
