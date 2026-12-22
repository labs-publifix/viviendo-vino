"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { DarkBlock } from "@/app/_ui/DarkBlock";
import { alVolverAlInicio } from "@/lib/quiz/volver-al-inicio";
import { Icon } from "@/app/_ui/Icon";
import { NumberedLabel } from "@/app/_ui/Typography";
import { sessionId, track, visitOrigin } from "@/lib/quiz/client";
import { completas, pasosDe, type Afinar, type Extra, type PasoId, type RespuestasPlan } from "@/lib/quiz/plan";
import type { ResultadoPlan } from "@/lib/quiz/plan-result";
import { Resultado } from "./Resultado";
import styles from "./plan.module.css";

// Quiz IA "¿Qué vino va con tu plan?" (22 dic 2026). Es el hero de la portada y también /quiz: la primera pregunta ya
// está en pantalla y tocar una opción es empezar. En escritorio las preguntas cambian en su lugar, junto a la foto; en
// celular y tableta, al primer toque se abren a pantalla completa. El resultado sustituye al bloque oscuro y queda
// dentro de la página, con la tienda justo debajo.

const FOTO = [640, 960, 1280, 1448];
const srcSet = (ext: string) => FOTO.map((w) => `/img/quiz/final-${w}.${ext} ${w}w`).join(", ");
const IMAGEN = { src: "/img/quiz/final-960.webp", width: 1448, height: 1086, clean: true, srcSet: { avif: srcSet("avif"), webp: srcSet("webp") }, sizes: "(max-width: 1023px) 100vw, 62vw" };

const CELULAR = "(max-width: 1023px)";
const useCelular = () =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(CELULAR);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(CELULAR).matches,
    () => false,
  );

type Vista = "preguntas" | "buscando" | "resultado";
const ORDEN: PasoId[] = ["plan", "mesa", "antojo", "estilo", "precio"];
/** Número de pregunta con el que se mide (fijo aunque un regalo tenga una menos). */
const numero = (id: PasoId) => ORDEN.indexOf(id) + 1;

export function QuizPlan({ origen }: { origen: "portada" | "quiz" }) {
  const celular = useCelular();
  const [r, setR] = useState<Partial<RespuestasPlan>>({});
  const [extra, setExtra] = useState<Extra>({});
  const [comentario, setComentario] = useState("");
  /** Lo que ya contestó con sus palabras: no se vuelve a preguntar. */
  const [entendido, setEntendido] = useState<PasoId[]>([]);
  const [actual, setActual] = useState<PasoId>("plan");
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<Vista>("preguntas");
  const [elegida, setElegida] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ data: ResultadoPlan; compartible: boolean } | null>(null);
  const [afinando, setAfinando] = useState(false);

  const empezo = useRef(false);
  const veces = useRef(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const bloque = useRef<HTMLDivElement>(null);
  const capa = useRef<HTMLDivElement>(null);
  const enHistorial = useRef(false);
  const turno = useRef(0);

  const pasos = pasosDe(r.plan);
  const porPreguntar = pasos.filter((p) => p.id === "plan" || !entendido.includes(p.id));
  const paso = pasos.find((p) => p.id === actual) ?? pasos[0];
  const lugar = Math.max(0, porPreguntar.findIndex((p) => p.id === paso.id));
  const enCapa = celular && abierto && vista !== "resultado";

  const empezar = () => {
    if (empezo.current) return;
    empezo.current = true;
    track("inicio", { origen: visitOrigin() ?? origen });
  };

  // ---------- Moverse entre preguntas ----------

  const enfocar = () => window.requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }));
  const irA = (id: PasoId) => {
    setActual(id);
    setElegida(null);
    if (id !== "plan") track("pregunta", { pregunta: numero(id) });
    enfocar();
  };

  const cerrarCapa = useCallback(() => {
    setAbierto(false);
    if (enHistorial.current) {
      enHistorial.current = false;
      window.history.back();
    }
  }, []);

  /** `tapar`: false al afinar, para que el resultado siga en pantalla mientras llega el nuevo. */
  const buscar = async (resp: RespuestasPlan, ex: Extra, tapar = true) => {
    if (tapar) setVista("buscando");
    setError(null);
    const mio = ++turno.current;
    try {
      const res = await fetch("/api/quiz/plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ respuestas: resp, extra: ex, comentario: comentario || undefined, session_id: sessionId(), origen: visitOrigin() ?? origen, repeticion: veces.current > 0 }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; resultado?: ResultadoPlan; compartible?: boolean } | null;
      if (!res.ok || !json?.ok || !json.resultado) throw new Error(json?.error);
      if (mio !== turno.current) return;
      veces.current++;
      const data = json.resultado;
      flushSync(() => {
        setResultado({ data, compartible: Boolean(json.compartible) });
        setVista("resultado");
        cerrarCapa();
      });
      track("resultado", { quiz_id: json.compartible ? data.id : undefined });
    } catch (err) {
      if (mio !== turno.current) return;
      setVista((v) => (v === "buscando" ? "preguntas" : v));
      setError((err instanceof Error && err.message) || "No pudimos elegir tu vino. Revisa tu conexión y vuelve a intentar.");
    }
  };

  /** Pasa a la siguiente pregunta sin contestar, o busca el vino si ya no falta ninguna. */
  const seguir = (resp: Partial<RespuestasPlan>, ex: Extra, dichas: PasoId[], desde: PasoId) => {
    const lista = pasosDe(resp.plan);
    const i = lista.findIndex((p) => p.id === desde);
    const falta = lista.slice(i + 1).find((p) => !dichas.includes(p.id)) ?? lista.find((p) => resp[p.id] === undefined);
    if (falta) return irA(falta.id);
    const listas = completas(resp);
    if (listas) void buscar(listas, ex);
  };

  const elegir = (id: string) => {
    if (elegida) return;
    empezar();
    setError(null);
    if (celular && !abierto) setAbierto(true);
    const resp = { ...r, [paso.id]: id } as Partial<RespuestasPlan>;
    // Contestar a mano manda sobre lo que se había entendido del texto.
    const ex = paso.id === "mesa" ? { ...extra, plato: null } : paso.id === "precio" ? { ...extra, topeCentavos: null } : extra;
    setR(resp);
    setExtra(ex);
    setElegida(id);
    // Un instante con la opción marcada, para que se vea qué se tocó.
    window.setTimeout(() => {
      setElegida(null);
      seguir(resp, ex, entendido, paso.id);
    }, 180);
  };

  const atras = () => {
    setError(null);
    if (lugar > 0) irA(porPreguntar[lugar - 1].id);
    else if (abierto) cerrarCapa();
  };

  const contar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const texto = comentario.trim();
    if (texto.length < 3 || leyendo) return;
    empezar();
    setLeyendo(true);
    setError(null);
    track("comentario");
    try {
      const res = await fetch("/api/quiz/interpretar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ comentario: texto }) });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; respuestas?: Partial<RespuestasPlan>; extra?: Extra } | null;
      if (!res.ok || !json?.ok || !json.respuestas) throw new Error(json?.error);
      const dichas = ORDEN.filter((id) => json.respuestas![id] !== undefined);
      if (dichas.length === 0) {
        setError("No reconocimos un plan en lo que escribiste. Elige una opción para empezar.");
        return;
      }
      const resp = { ...r, ...json.respuestas };
      const ex = json.extra ?? {};
      setR(resp);
      setExtra(ex);
      setEntendido(dichas);
      if (celular && !abierto) setAbierto(true);
      if (dichas.includes("plan")) seguir(resp, ex, dichas, "plan");
      else {
        setActual("plan");
        enfocar();
      }
    } catch (err) {
      setError((err instanceof Error && err.message) || "No pudimos leer tu plan. Elige una opción para empezar.");
    } finally {
      setLeyendo(false);
    }
  };

  const limpiar = useCallback(() => {
    turno.current++; // si había una búsqueda en camino, su respuesta ya no cuenta
    setR({});
    setExtra({});
    setComentario("");
    setEntendido([]);
    setActual("plan");
    setResultado(null);
    setElegida(null);
    setAfinando(false);
    setVista("preguntas");
    setError(null);
  }, []);

  const reiniciar = () => {
    track("repetir");
    limpiar();
    window.requestAnimationFrame(() => {
      bloque.current?.scrollIntoView({ block: "start" });
      titulo.current?.focus({ preventScroll: true });
    });
  };

  // El logo (o "Quiz" en el menú) regresa a la primera pregunta aunque ya estés en esta dirección.
  useLayoutEffect(
    () =>
      alVolverAlInicio(origen === "portada" ? "/" : "/quiz", () => {
        limpiar();
        window.scrollTo(0, 0);
      }),
    [origen, limpiar],
  );

  const afinar = async (a: Afinar) => {
    const listas = completas({ ...r, afinar: a });
    if (!listas) return;
    setAfinando(true);
    track("afinar", { quiz_id: resultado?.compartible ? resultado.data.id : undefined });
    setR(listas);
    await buscar(listas, extra, false);
    setAfinando(false);
  };

  // ---------- Resultado a la vista ----------

  const idResultado = vista === "resultado" ? resultado?.data.id : undefined;
  useEffect(() => {
    if (!idResultado) return;
    // Después de cerrar la capa (y del "atrás" del historial), el resultado queda arriba.
    const t = window.setTimeout(() => {
      bloque.current?.scrollIntoView({ block: "start" });
      titulo.current?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(t);
  }, [idResultado]);

  // ---------- Pantalla completa en celular ----------

  const volver = useRef(atras);
  useEffect(() => {
    volver.current = atras;
  });

  // El botón "atrás" del teléfono regresa una pregunta; en la primera, cierra.
  useEffect(() => {
    if (!enCapa) return;
    const empujar = () => {
      window.history.pushState(null, "", window.location.href);
      enHistorial.current = true;
    };
    if (!enHistorial.current) empujar();
    const alVolver = () => {
      if (!enHistorial.current) return;
      enHistorial.current = false;
      if (capa.current?.dataset.primera === "si") setAbierto(false);
      else {
        empujar();
        volver.current();
      }
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, [enCapa]);

  // Sin desplazar la página de atrás y con el foco dentro.
  useEffect(() => {
    if (!enCapa) return;
    const html = document.documentElement;
    const antes = html.style.overflow;
    html.style.overflow = "hidden";
    const foco = document.activeElement as HTMLElement | null;
    titulo.current?.focus({ preventScroll: true });
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") return cerrarCapa();
      if (e.key !== "Tab" || !capa.current) return;
      const xs = [...capa.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input")];
      const primero = xs[0];
      const ultimo = xs[xs.length - 1];
      if (e.shiftKey && (document.activeElement === primero || document.activeElement === titulo.current)) {
        e.preventDefault();
        ultimo?.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero?.focus();
      }
    };
    document.addEventListener("keydown", alTeclear);
    return () => {
      html.style.overflow = antes;
      document.removeEventListener("keydown", alTeclear);
      if (foco?.isConnected) foco.focus({ preventScroll: true });
    };
  }, [enCapa, cerrarCapa]);

  // ---------- Pintar ----------

  if (vista === "resultado" && resultado) {
    return (
      <div ref={bloque} className={styles.ancla}>
        <Resultado key={resultado.data.id} result={resultado.data} compartible={resultado.compartible} titleRef={titulo} afinar={r.afinar} afinando={afinando} onAfinar={afinar} onRepetir={reiniciar} />
        {error && (
          <p className={styles.errorClaro} role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  const primera = lugar === 0;
  const panel = (
    <div className={`${styles.panel} ${enCapa ? styles.panelCapa : ""}`} aria-busy={vista === "buscando" || undefined}>
      <div className={styles.arriba}>
        {primera && !enCapa ? (
          <NumberedLabel tone="dark">La selección de Rafa Aguirre</NumberedLabel>
        ) : (
          <Avance lugar={vista === "buscando" ? porPreguntar.length : lugar} total={porPreguntar.length} onAtras={atras} atras={!primera || enCapa} />
        )}
        {enCapa && (
          <button
            type="button"
            className={styles.cerrar}
            aria-label="Cerrar el quiz"
            onClick={() => {
              track("cerrar", { pregunta: numero(paso.id) });
              cerrarCapa();
            }}
          >
            <Icon name="close" size={22} />
          </button>
        )}
      </div>

      {vista === "buscando" ? (
        <div className={styles.buscando} role="status">
          <span className={styles.copa} aria-hidden="true">
            <Icon name="glass" size={40} />
          </span>
          <p>Eligiendo tu vino…</p>
        </div>
      ) : (
        <>
          <h1 ref={titulo} tabIndex={-1} id="quiz-titulo" className={paso.id === "plan" ? styles.tituloPlan : styles.titulo}>
            {paso.id === "plan" ? <>¿Qué vino va con tu <em>plan?</em></> : paso.titulo}
          </h1>
          {paso.id === "plan" && <p className={styles.bajada}>Elige tu plan y en {pasos.length - 1} toques más te decimos qué botella llevar.</p>}
          <div key={paso.id} className={`${styles.opciones} ${paso.opciones.length > 4 ? styles.seis : paso.opciones.length === 3 ? styles.tres : ""}`} role="group" aria-labelledby="quiz-titulo">
            {paso.opciones.map((o) => {
              const marcada = elegida ? elegida === o.id : r[paso.id] === o.id;
              return (
                <button key={o.id} type="button" className={`${styles.opcion} ${marcada ? styles.marcada : ""}`} aria-pressed={marcada} onClick={() => elegir(o.id)}>
                  <span>{o.texto}</span>
                  {o.detalle && <small>{o.detalle}</small>}
                </button>
              );
            })}
          </div>
          {paso.id === "plan" && (
            <form className={styles.contar} onSubmit={contar}>
              <label htmlFor="quiz-comentario">O cuéntalo con tus palabras</label>
              <div className={styles.campo}>
                <input
                  id="quiz-comentario"
                  type="text"
                  value={comentario}
                  maxLength={200}
                  autoComplete="off"
                  enterKeyHint="go"
                  placeholder="Viene mi suegra y hay mole"
                  onChange={(e) => setComentario(e.target.value)}
                />
                <button type="submit" aria-label="Buscar con mi plan" disabled={leyendo || comentario.trim().length < 3}>
                  {leyendo ? <span className={styles.giro} aria-hidden="true" /> : <Icon name="arrow" size={20} />}
                </button>
              </div>
            </form>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </>
      )}

      <Link href="/vinos" className={styles.verTodos} onClick={() => track("ver_vinos", { pregunta: numero(paso.id) })}>
        Prefiero ver todos los vinos
      </Link>
    </div>
  );

  return (
    <div ref={bloque} className={styles.ancla}>
      <DarkBlock aria-labelledby="quiz-titulo" image={IMAGEN}>
        {enCapa ? <div className={styles.hueco} aria-hidden="true" /> : panel}
      </DarkBlock>
      {enCapa &&
        createPortal(
          <Capa refCapa={capa} primera={primera}>
            {panel}
          </Capa>,
          document.body,
        )}
    </div>
  );
}

function Capa({ refCapa, primera, children }: { refCapa: React.RefObject<HTMLDivElement | null>; primera: boolean; children: ReactNode }) {
  return (
    <div ref={refCapa} className={styles.capa} role="dialog" aria-modal="true" aria-labelledby="quiz-titulo" data-primera={primera ? "si" : "no"}>
      {children}
    </div>
  );
}

function Avance({ lugar, total, onAtras, atras }: { lugar: number; total: number; onAtras: () => void; atras: boolean }) {
  return (
    <div className={styles.avance}>
      {atras && (
        <button type="button" className={styles.atras} onClick={onAtras}>
          <span aria-hidden="true">
            <Icon name="arrow" size={18} />
          </span>
          Atrás
        </button>
      )}
      <p className={styles.cuenta}>
        {Math.min(lugar + 1, total)} de {total}
      </p>
      <span className={styles.barra} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i < lugar ? styles.hecho : i === lugar ? styles.enCurso : undefined} />
        ))}
      </span>
    </div>
  );
}
