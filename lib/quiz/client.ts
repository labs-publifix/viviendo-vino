import { evento } from "@/lib/analytics";
// Utilidades del Quiz IA en el navegador: id anónimo y eventos del embudo. Si el navegador no deja guardar (modo
// privado, almacenamiento bloqueado), todo sigue funcionando.

const SESSION_KEY = "vv_quiz_session";

export function sessionId(): string | undefined {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

/** Origen de la visita (?origen=, ?o= o ?utm_source=), saneado como lo valida el servidor. */
export function visitOrigin(): string | undefined {
  try {
    const p = new URLSearchParams(window.location.search);
    const raw = p.get("origen") ?? p.get("o") ?? p.get("utm_source");
    return raw && /^[a-z0-9_-]{1,40}$/i.test(raw) ? raw.toLowerCase() : undefined;
  } catch {
    return undefined;
  }
}

export type QuizEvent = "inicio" | "pregunta" | "comentario" | "resultado" | "compartido" | "copiado" | "tarjeta" | "carrito" | "guardar" | "repetir" | "visita_compartida" | "afinar" | "cerrar" | "ver_vinos";

/** Evento del embudo. sendBeacon sobrevive a la navegación (por ejemplo, al ir al catálogo). */
export function track(tipo: QuizEvent, extra: { quiz_id?: string; pregunta?: number; origen?: string; carrito_id?: string } = {}) {
  evento(`quiz_${tipo}`, { ...(extra.pregunta !== undefined ? { pregunta: extra.pregunta } : {}), ...(extra.origen ? { origen: extra.origen } : {}) });
  try {
    const body = JSON.stringify({ tipo, session_id: sessionId(), ...extra });
    if (navigator.sendBeacon?.("/api/quiz/event", new Blob([body], { type: "text/plain" }))) return;
    void fetch("/api/quiz/event", { method: "POST", body, keepalive: true }).catch(() => undefined);
  } catch {
    // Medir nunca debe romper el quiz.
  }
}
