"use client";

import { useSyncExternalStore } from "react";
import { evento } from "@/lib/analytics";
import { avanceEscucha, empezarEscucha } from "@/lib/audio/medicion";
import type { Pista } from "@/lib/audio/pista";

// La voz de Rafa: un solo <audio> para toda la tienda. Suena un audio a la vez, sigue sonando al cambiar de página
// (el marco de la tienda no se desmonta) y nunca empieza solo: solo arranca con un clic.

export type { Pista };

export type Origen = "tarjeta" | "foto" | "ficha" | "reproductor" | "sistema" | "blog" | "quiz";
export type EstadoVoz = "cargando" | "sonando" | "pausa" | "fin" | "error";

type Snapshot = { pista: Pista | null; estado: EstadoVoz; visibles: ReadonlySet<string> };

let audio: HTMLAudioElement | null = null;
let snap: Snapshot = { pista: null, estado: "pausa", visibles: new Set() };
let tiempo = 0;
let origen: Origen = "tarjeta";
/** La escucha en curso (métricas): una por cada play de un vino, o por volver a escucharlo al terminar. */
let escucha: string | null = null;
let mayor = 0;
const oyentes = new Set<() => void>();
const oyentesTiempo = new Set<() => void>();
let raf = 0;

function emitir(parcial: Partial<Snapshot>) {
  snap = { ...snap, ...parcial };
  oyentes.forEach((f) => f());
}
function emitirTiempo(t: number) {
  tiempo = t;
  oyentesTiempo.forEach((f) => f());
}

function bucle() {
  cancelAnimationFrame(raf);
  let ultimo = -1;
  const paso = () => {
    if (!audio) return;
    const t = audio.currentTime;
    // ~30 cuadros por segundo bastan para que la onda avance suave.
    if (Math.abs(t - ultimo) > 0.033) {
      ultimo = t;
      emitirTiempo(t);
    }
    if (!audio.paused) raf = requestAnimationFrame(paso);
  };
  raf = requestAnimationFrame(paso);
}

function elemento(): HTMLAudioElement {
  if (audio) return audio;
  const a = new Audio();
  a.preload = "none";
  a.addEventListener("playing", () => {
    emitir({ estado: "sonando" });
    bucle();
  });
  a.addEventListener("waiting", () => emitir({ estado: "cargando" }));
  a.addEventListener("pause", () => {
    if (!a.ended && snap.estado !== "error") emitir({ estado: "pausa" });
    emitirTiempo(a.currentTime);
  });
  a.addEventListener("ended", () => {
    emitir({ estado: "fin" });
    emitirTiempo(snap.pista?.segundos ?? a.currentTime);
    if (snap.pista) {
      evento("voz_rafa_completo", { vino: snap.pista.slug, origen });
      avanceEscucha(escucha, snap.pista.slug, 1);
    }
  });
  a.addEventListener("error", () => {
    if (a.getAttribute("src")) emitir({ estado: "error" });
  });
  a.addEventListener("seeked", () => emitirTiempo(a.currentTime));
  // Hasta dónde llegó la escucha (lo más lejos que sonó, sin contar saltos hacia atrás).
  a.addEventListener("timeupdate", () => {
    const p = snap.pista;
    if (!p || a.paused) return;
    const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : p.segundos;
    mayor = Math.max(mayor, a.currentTime / dur);
    avanceEscucha(escucha, p.slug, mayor);
  });
  audio = a;
  return a;
}

function sesionMedia(p: Pista) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: p.nombre,
      artist: "Rafa Aguirre",
      album: "La voz de Rafa · Viviendo Vino",
      artwork: p.imagen ? [{ src: new URL(p.imagen, location.href).href, sizes: "880x1184", type: p.imagen.endsWith(".png") ? "image/png" : p.imagen.endsWith(".jpg") ? "image/jpeg" : "image/webp" }] : [],
    });
    navigator.mediaSession.setActionHandler("play", () => reanudar("sistema"));
    navigator.mediaSession.setActionHandler("pause", () => pausar());
    navigator.mediaSession.setActionHandler("stop", () => cerrar());
    navigator.mediaSession.setActionHandler("seekto", (d) => d.seekTime != null && buscar(d.seekTime));
    navigator.mediaSession.setActionHandler("seekbackward", () => buscar(tiempo - 10));
    navigator.mediaSession.setActionHandler("seekforward", () => buscar(tiempo + 10));
  } catch {
    // Algunos navegadores no aceptan todas las acciones; el audio funciona igual.
  }
}

/** Reproduce la pista (o la continúa si ya es la actual). `desde` en segundos. */
export function reproducir(p: Pista, o: Origen, desde?: number) {
  const a = elemento();
  origen = o;
  if (snap.pista?.slug !== p.slug) {
    a.src = p.url;
    emitirTiempo(0);
    emitir({ pista: p, estado: "cargando" });
    sesionMedia(p);
    evento("voz_rafa_play", { vino: p.slug, origen: o });
    escucha = empezarEscucha(p.slug, o);
    mayor = 0;
  } else if (snap.estado === "fin") {
    a.currentTime = 0;
    escucha = empezarEscucha(p.slug, o);
    mayor = 0;
  }
  if (desde != null) {
    const fijar = () => {
      a.currentTime = Math.max(0, Math.min(desde, p.segundos - 0.1));
      emitirTiempo(a.currentTime);
    };
    if (a.readyState >= 1) fijar();
    else a.addEventListener("loadedmetadata", fijar, { once: true });
  }
  if (a.paused) {
    if (snap.estado !== "sonando") emitir({ estado: "cargando" });
    a.play().catch(() => emitir({ estado: snap.estado === "cargando" ? "error" : "pausa" }));
  }
}

export function reanudar(o: Origen) {
  if (snap.pista) reproducir(snap.pista, o);
}
export function pausar() {
  audio?.pause();
}
/** Mueve la reproducción (segundos). Si la pista está en pausa, se queda en pausa. */
export function buscar(t: number) {
  if (!audio || !snap.pista) return;
  const max = Number.isFinite(audio.duration) ? audio.duration : snap.pista.segundos;
  audio.currentTime = Math.max(0, Math.min(t, max - 0.05));
  if (snap.estado === "fin") emitir({ estado: "pausa" });
  emitirTiempo(audio.currentTime);
}
export function alternar(p: Pista, o: Origen) {
  if (snap.pista?.slug === p.slug && (snap.estado === "sonando" || snap.estado === "cargando")) pausar();
  else reproducir(p, o);
}
/** Cierra el reproductor: detiene y suelta el audio. */
export function cerrar() {
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  cancelAnimationFrame(raf);
  emitirTiempo(0);
  emitir({ pista: null, estado: "pausa" });
}

/** La tarjeta de la ficha avisa si está en pantalla: así el reproductor fijo no repite lo que ya se ve. */
export function marcarVisible(slug: string, visible: boolean) {
  const v = new Set(snap.visibles);
  if (visible) v.add(slug);
  else v.delete(slug);
  emitir({ visibles: v });
}

const SERVIDOR: Snapshot = { pista: null, estado: "pausa", visibles: new Set() };

export function useVoz(): Snapshot {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => snap,
    () => SERVIDOR,
  );
}

/** Segundo actual de la pista activa (se actualiza ~30 veces por segundo mientras suena). */
export function useTiempo(): number {
  return useSyncExternalStore(
    (f) => {
      oyentesTiempo.add(f);
      return () => oyentesTiempo.delete(f);
    },
    () => tiempo,
    () => 0,
  );
}
