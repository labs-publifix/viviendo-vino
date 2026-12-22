"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { tiempo, tiempoLeido } from "@/lib/audio/rules";
import { Icon } from "../Icon";
import { alternar, buscar, cerrar, marcarVisible, reproducir, useTiempo, useVoz, type Origen, type Pista } from "./voz-store";
import styles from "./voz.module.css";

// La voz de Rafa (15 dic 2026). Tres piezas que comparten un solo audio:
// - EscucharRafa: botón sobre la foto del vino (tarjetas y ficha).
// - VozDeRafa: la tarjeta de la ficha, con la forma de onda real del audio para adelantar o regresar.
// - ReproductorRafa: barra fija abajo que aparece al reproducir y sigue sonando al cambiar de página.

export type { Pista };

function usePista(p: Pista) {
  const { pista, estado } = useVoz();
  const activa = pista?.slug === p.slug;
  return { activa, estado: activa ? estado : null, sonando: activa && (estado === "sonando" || estado === "cargando") };
}

// Glifos rellenos (el set de íconos es de trazo): se leen mejor en un botón chico.
function IconoEstado({ estado, size }: { estado: string | null; size: number }) {
  if (estado === "cargando") return <span className={styles.spinner} style={{ width: size, height: size }} aria-hidden="true" />;
  if (estado === "fin") return <Icon name="refresh" size={size} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={estado === "sonando" ? undefined : styles.playIcon}>
      {estado === "sonando" ? (
        <path d="M7 5h3.2v14H7zM13.8 5H17v14h-3.2z" fill="currentColor" />
      ) : (
        <path d="M8 4.8v14.4a.8.8 0 0 0 1.2.7l11-7.2a.8.8 0 0 0 0-1.4l-11-7.2A.8.8 0 0 0 8 4.8z" fill="currentColor" />
      )}
    </svg>
  );
}

/** Tres barras que se mueven mientras suena (quietas con movimiento reducido). */
function Ecualizador() {
  return (
    <span className={styles.eq} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

// ---------- Botón sobre la foto ----------

export function EscucharRafa({ pista, origen = "tarjeta" }: { pista: Pista; origen?: Extract<Origen, "tarjeta" | "foto"> }) {
  const { activa, estado, sonando } = usePista(pista);
  const t = useTiempo();
  const avance = activa ? Math.min(1, t / pista.segundos) : 0;
  const accion = sonando ? "Pausar" : estado === "fin" ? "Volver a escuchar" : "Escuchar";
  return (
    <button
      type="button"
      className={`${styles.pill} ${activa ? styles.pillActiva : ""}`}
      onClick={() => alternar(pista, origen)}
      aria-label={`${accion} a Rafa hablar de ${pista.nombre} (${Math.round(pista.segundos)} segundos)`}
      aria-pressed={sonando}
    >
      <span className={styles.pillIcono} style={{ "--p": avance } as React.CSSProperties}>
        <IconoEstado estado={estado} size={12} />
      </span>
      <span className={styles.pillTexto} aria-hidden="true">
        {sonando && <Ecualizador />}
        <span className={styles.pillNombre}>Rafa</span>
      </span>
      <span className={styles.pillTiempo} aria-hidden="true">
        {activa && estado !== "fin" ? tiempo(Math.max(0, pista.segundos - t)) : tiempo(pista.segundos)}
      </span>
    </button>
  );
}

// ---------- Forma de onda (también es la barra para adelantar) ----------

function Onda({ pista, origen, etiqueta }: { pista: Pista; origen: Origen; etiqueta: string }) {
  const { activa } = usePista(pista);
  const t = useTiempo();
  const ref = useRef<HTMLDivElement>(null);
  const [arrastre, setArrastre] = useState<number | null>(null);
  const actual = arrastre ?? (activa ? t : 0);
  const avance = Math.min(1, actual / pista.segundos);

  const segundoEn = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (x - r.left) / r.width)) * pista.segundos;
  };
  const ir = (s: number) => (activa ? buscar(s) : reproducir(pista, origen, s));

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrastre(segundoEn(e.clientX));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (arrastre !== null) setArrastre(segundoEn(e.clientX));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (arrastre === null) return;
    ir(segundoEn(e.clientX));
    setArrastre(null);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const pasos: Record<string, number> = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 10, PageDown: -10 };
    let s: number | null = null;
    if (e.key in pasos) s = actual + pasos[e.key];
    else if (e.key === "Home") s = 0;
    else if (e.key === "End") s = pista.segundos - 1;
    if (s === null) return;
    e.preventDefault();
    ir(Math.max(0, Math.min(pista.segundos - 0.5, s)));
  };

  const barras = pista.picos.map((h, i) => <i key={i} style={{ height: `${Math.max(10, h)}%` }} />);
  return (
    <div
      ref={ref}
      className={`${styles.onda} ${arrastre !== null ? styles.ondaArrastre : ""}`}
      role="slider"
      tabIndex={0}
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={Math.round(pista.segundos)}
      aria-valuenow={Math.round(actual)}
      aria-valuetext={tiempoLeido(actual, pista.segundos)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setArrastre(null)}
      onKeyDown={key}
    >
      <span className={styles.ondaBase} aria-hidden="true">
        {barras}
      </span>
      <span className={styles.ondaHecha} aria-hidden="true" style={{ clipPath: `inset(0 ${100 - avance * 100}% 0 0)` }}>
        {barras}
      </span>
      <span className={styles.ondaCabezal} aria-hidden="true" style={{ left: `${avance * 100}%`, opacity: activa || arrastre !== null ? 1 : 0 }} />
    </div>
  );
}

// ---------- Tarjeta de la ficha ----------

export function VozDeRafa({
  pista,
  texto,
  origen = "ficha",
  titulo = "Rafa te cuenta por qué lo eligió",
  children,
}: {
  pista: Pista;
  texto: string | null;
  /** "blog": la tarjeta dentro de un artículo (se mide aparte). */
  origen?: Extract<Origen, "ficha" | "blog" | "quiz">;
  titulo?: string;
  /** Pie opcional bajo la onda (en el blog: el vino, su precio y "Agregar"). */
  children?: React.ReactNode;
}) {
  const { activa, estado, sonando } = usePista(pista);
  const t = useTiempo();
  const id = useId();
  const ref = useRef<HTMLElement>(null);

  // Mientras esta tarjeta se ve, el reproductor fijo no aparece (no repite lo que ya está en pantalla).
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => marcarVisible(pista.slug, e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => {
      io.disconnect();
      marcarVisible(pista.slug, false);
    };
  }, [pista.slug]);

  const accion = sonando ? "Pausar" : estado === "fin" ? "Volver a escuchar" : "Escuchar";
  return (
    <section ref={ref} className={`${styles.voz} ${activa ? styles.vozActiva : ""}`} aria-labelledby={`${id}-t`}>
      <div className={styles.vozHead}>
        <button type="button" className={styles.vozBoton} onClick={() => alternar(pista, origen)} aria-label={`${accion} a Rafa`} aria-describedby={`${id}-t`}>
          <IconoEstado estado={estado} size={22} />
        </button>
        <div className={styles.vozTitulos}>
          <p className={styles.vozEtiqueta}>
            La voz de Rafa {sonando && <Ecualizador />}
          </p>
          <h2 id={`${id}-t`} className={styles.vozTitulo}>
            {titulo}
          </h2>
        </div>
      </div>
      <div className={styles.vozOnda}>
        <Onda pista={pista} origen={origen} etiqueta={`Avance del audio de Rafa sobre ${pista.nombre}`} />
        <p className={styles.vozTiempo} aria-hidden="true">
          <span>{tiempo(activa ? t : 0)}</span>
          <span>{tiempo(pista.segundos)}</span>
        </p>
      </div>
      {estado === "error" && <p className={styles.vozError}>No pudimos reproducir el audio. Revisa tu conexión y vuelve a intentar.</p>}
      {children}
      {texto && (
        <div className={styles.vozPie}>
          <details className={styles.transcripcion}>
            <summary>
              Leer lo que dice Rafa <Icon name="chevron" size={14} />
            </summary>
            <p>{texto}</p>
          </details>
        </div>
      )}
    </section>
  );
}

// ---------- Reproductor fijo ----------

export function ReproductorRafa() {
  const { pista, estado, visibles } = useVoz();
  const t = useTiempo();
  const visible = !!pista && !visibles.has(pista.slug);
  const ref = useRef<HTMLDivElement>(null);

  // Reserva su alto abajo de la página y sube el aviso del carrito para que no se encimen.
  useEffect(() => {
    const root = document.documentElement;
    if (!visible || !ref.current) {
      root.style.removeProperty("--vv-dock");
      return;
    }
    const fijar = () => root.style.setProperty("--vv-dock", `${ref.current!.offsetHeight + 12}px`);
    fijar();
    const ro = new ResizeObserver(fijar);
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--vv-dock");
    };
  }, [visible]);

  if (!pista) return null;
  const sonando = estado === "sonando" || estado === "cargando";
  const avance = Math.min(1, t / pista.segundos);
  const accion = sonando ? "Pausar" : estado === "fin" ? "Volver a escuchar" : "Reanudar";
  return (
    <div
      ref={ref}
      className={`${styles.dock} ${visible ? styles.dockVisible : ""}`}
      role="region"
      aria-label="Reproductor de la voz de Rafa"
      aria-hidden={!visible}
      inert={!visible}
      onKeyDown={(e) => e.key === "Escape" && cerrar()}
    >
      <div className={styles.dockBarra} aria-hidden="true">
        <span style={{ transform: `scaleX(${avance})` }} />
      </div>
      {pista.imagen ? (
        // eslint-disable-next-line @next/next/no-img-element -- miniatura de la foto ya optimizada
        <img src={pista.imagen} alt="" width={36} height={48} className={styles.dockFoto} />
      ) : (
        <span className={styles.dockFoto} aria-hidden="true">
          <Icon name="bottle" size={18} />
        </span>
      )}
      <div className={styles.dockTexto}>
        <span className={styles.dockEtiqueta}>
          {estado === "error" ? "No se pudo reproducir" : "La voz de Rafa"} {sonando && <Ecualizador />}
        </span>
        <Link href={pista.href} className={styles.dockNombre}>
          {pista.nombre}
        </Link>
      </div>
      <span className={styles.dockTiempo} aria-hidden="true">
        {tiempo(t)} / {tiempo(pista.segundos)}
      </span>
      <button type="button" className={styles.dockPlay} onClick={() => alternar(pista, "reproductor")} aria-label={`${accion} a Rafa`}>
        <IconoEstado estado={estado} size={18} />
      </button>
      <button type="button" className={styles.dockCerrar} onClick={cerrar} aria-label="Cerrar el reproductor">
        <Icon name="close" size={18} />
      </button>
      <span className="vv-sr-only" aria-live="polite">
        {estado === "fin" ? `Terminó el audio de ${pista.nombre}.` : estado === "error" ? "No pudimos reproducir el audio." : ""}
      </span>
    </div>
  );
}
