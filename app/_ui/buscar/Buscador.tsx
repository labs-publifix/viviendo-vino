"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { buscarArticulos, buscarVinos, sugerencias, type IndiceBusqueda, type VinoBuscable } from "@/lib/buscar/rules";
import { formatMXN } from "@/lib/money";
import { etiquetaSeleccion } from "@/lib/seleccion";
import { AgregarVino } from "../AgregarVino";
import { Icon } from "../Icon";
import styles from "./Buscador.module.css";

// Buscador de la tienda (16 dic 2026). Lupa en el encabezado (y "/" o Ctrl/⌘ K): abre un <dialog> modal, que da el
// foco atrapado, Escape y el fondo inerte. Escritorio: panel centrado arriba. Celular: pantalla completa con el campo
// arriba. Busca al escribir sobre un índice pequeño (/api/buscar) que se pide una sola vez, al acercarse a la lupa.
// Enter o "Ver todos" lleva al catálogo filtrado (/vinos?q=…), que usa las mismas reglas.

const TIPOS = [
  { href: "/vinos?tipo=tintos#vinos", label: "Tintos" },
  { href: "/vinos?tipo=blancos-rosado#vinos", label: "Blancos y rosados" },
  { href: "/vinos?tipo=espumosos#vinos", label: "Espumosos" },
  { href: "/vinos#kits", label: "Kits con envío gratis" },
];
const MAX_VINOS = 6;
/** El catálogo lo escucha para aplicar una búsqueda hecha desde la lupa sin recargar. */
export const EVENTO_BUSCAR = "vv:buscar";

let pedido: Promise<IndiceBusqueda> | null = null;
function cargarIndice(): Promise<IndiceBusqueda> {
  pedido ??= fetch("/api/buscar")
    .then((r) => (r.ok ? (r.json() as Promise<IndiceBusqueda>) : Promise.reject(new Error(String(r.status)))))
    .catch((e) => {
      pedido = null; // el siguiente intento vuelve a pedirlo
      throw e;
    });
  return pedido;
}

const enCampo = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function Buscador({ className, onOpen }: { className?: string; onOpen?: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const [indice, setIndice] = useState<IndiceBusqueda | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const id = useId();
  const listaRef = useRef<HTMLDivElement>(null);

  const precargar = useCallback(() => {
    if (indice) return;
    cargarIndice().then(
      (i) => {
        setIndice(i);
        setError(false);
      },
      () => setError(true),
    );
  }, [indice]);

  const abrir = useCallback(() => {
    onOpen?.();
    precargar();
    const d = dialogRef.current;
    if (!d || d.open) return;
    d.showModal();
    document.documentElement.classList.add(styles.sinScroll);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [onOpen, precargar]);

  const cerrar = useCallback(() => dialogRef.current?.close(), []);

  // Atajos: "/" fuera de un campo, o Ctrl/⌘ K en cualquier lado.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        abrir();
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !enCampo(e.target)) {
        e.preventDefault();
        abrir();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [abrir]);

  const vinos = useMemo(() => (indice ? buscarVinos(indice.vinos, q) : []), [indice, q]);
  const articulos = useMemo(() => (indice ? buscarArticulos(indice.articulos, q) : []), [indice, q]);
  const atajos = useMemo(() => (indice ? sugerencias(indice.vinos) : []), [indice]);
  const visibles = vinos.slice(0, MAX_VINOS);
  const hayQ = q.trim().length > 0;
  const todos = `/vinos?q=${encodeURIComponent(q.trim())}#vinos`;

  const ir = (href: string) => {
    cerrar();
    // Ya en el catálogo: la página no se vuelve a montar, así que se le avisa la búsqueda nueva.
    if (window.location.pathname === "/vinos" && href.startsWith("/vinos?")) {
      window.dispatchEvent(new CustomEvent(EVENTO_BUSCAR, { detail: q.trim() }));
      return;
    }
    router.push(href);
  };

  // Flechas: del campo al primer resultado y entre resultados (enlaces normales, también alcanzables con Tab).
  const enlaces = () => [...(listaRef.current?.querySelectorAll<HTMLAnchorElement>("[data-resultado]") ?? [])];
  const onKeyDownCampo = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      const primero = enlaces()[0];
      if (primero) {
        e.preventDefault();
        primero.focus();
      }
    }
  };
  const onKeyDownLista = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const ls = enlaces();
    const i = ls.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    e.preventDefault();
    if (e.key === "ArrowDown") ls[Math.min(i + 1, ls.length - 1)].focus();
    else if (i === 0) inputRef.current?.focus();
    else ls[i - 1].focus();
  };

  return (
    <>
      <button
        ref={botonRef}
        type="button"
        className={`${styles.lupa} ${className ?? ""}`}
        aria-label="Buscar vinos"
        aria-haspopup="dialog"
        aria-keyshortcuts="/ Control+K Meta+K"
        onClick={abrir}
        onPointerEnter={precargar}
        onFocus={precargar}
      >
        <Icon name="search" size={22} />
      </button>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-label="Buscar vinos"
        onClose={() => {
          document.documentElement.classList.remove(styles.sinScroll);
          botonRef.current?.focus();
        }}
        onClick={(e) => {
          // Clic en el fondo (fuera del panel): cierra.
          if (e.target === dialogRef.current) cerrar();
        }}
      >
        <div className={styles.panel}>
          <form
            role="search"
            className={styles.barra}
            onSubmit={(e) => {
              e.preventDefault();
              if (hayQ) ir(todos);
            }}
          >
            <Icon name="search" size={20} />
            <input
              ref={inputRef}
              type="search"
              className={styles.campo}
              placeholder="Busca por vino, uva o región"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDownCampo}
              aria-label="Busca por vino, uva, región o productor"
              aria-describedby={`${id}-estado`}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
            />
            {hayQ && (
              <button type="button" className={styles.limpiar} aria-label="Borrar búsqueda" onClick={() => (setQ(""), inputRef.current?.focus())}>
                <Icon name="close" size={16} />
              </button>
            )}
            <button type="button" className={styles.cerrar} onClick={cerrar}>
              <span className={styles.cerrarTexto}>Cerrar</span>
              <kbd className={styles.esc}>Esc</kbd>
            </button>
          </form>

          <div className={styles.cuerpo} ref={listaRef} onKeyDown={onKeyDownLista}>
            <p id={`${id}-estado`} className={styles.sr} role="status" aria-live="polite">
              {hayQ && indice ? (vinos.length ? `${vinos.length} ${vinos.length === 1 ? "vino" : "vinos"}` : "Sin resultados") : ""}
            </p>

            {error && !indice && (
              <div className={styles.vacio}>
                <p>No pudimos cargar el buscador. Revisa tu conexión.</p>
                <Link href="/vinos" className={styles.verTodos} onClick={cerrar}>
                  Ver todos los vinos <Icon name="arrow" size={16} />
                </Link>
              </div>
            )}

            {!error && !indice && (
              <ul className={styles.lista} aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <li key={i} className={`${styles.fila} ${styles.esqueleto}`}>
                    <span className={styles.foto} />
                    <span className={styles.lineas}>
                      <span />
                      <span />
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {indice && !hayQ && (
              <div className={styles.inicio}>
                <section aria-labelledby={`${id}-tipos`}>
                  <h2 id={`${id}-tipos`} className={styles.titulo}>
                    Explora por tipo
                  </h2>
                  <ul className={styles.chips}>
                    {TIPOS.map((t) => (
                      <li key={t.href}>
                        <Link href={t.href} className={styles.chip} onClick={cerrar}>
                          {t.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
                {atajos.length > 0 && (
                  <section aria-labelledby={`${id}-atajos`}>
                    <h2 id={`${id}-atajos`} className={styles.titulo}>
                      Uvas y regiones
                    </h2>
                    <ul className={styles.chips}>
                      {atajos.map((s) => (
                        <li key={s}>
                          <button type="button" className={`${styles.chip} ${styles.chipSuave}`} onClick={() => (setQ(s), inputRef.current?.focus())}>
                            {s}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

            {indice && hayQ && (
              <>
                {visibles.length > 0 ? (
                  <section aria-labelledby={`${id}-vinos`}>
                    <h2 id={`${id}-vinos`} className={styles.titulo}>
                      Vinos <span className={styles.cuenta}>{vinos.length}</span>
                    </h2>
                    <ul className={styles.lista}>
                      {visibles.map((v) => (
                        <Resultado key={v.slug} vino={v} onIr={cerrar} />
                      ))}
                    </ul>
                    <Link
                      href={todos}
                      className={styles.verTodos}
                      onClick={(e) => {
                        e.preventDefault();
                        ir(todos);
                      }}
                      data-resultado
                    >
                      {vinos.length > MAX_VINOS ? `Ver los ${vinos.length} vinos` : "Ver en el catálogo"} <Icon name="arrow" size={16} />
                    </Link>
                  </section>
                ) : (
                  <div className={styles.vacio}>
                    <p>
                      No encontramos vinos con «{q.trim()}». Prueba con una uva, una región o un tipo de vino.
                    </p>
                    {atajos.length > 0 && (
                      <ul className={styles.chips}>
                        {atajos.slice(0, 4).map((s) => (
                          <li key={s}>
                            <button type="button" className={`${styles.chip} ${styles.chipSuave}`} onClick={() => (setQ(s), inputRef.current?.focus())}>
                              {s}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <Link href="/vinos" className={styles.verTodos} onClick={cerrar}>
                      Ver todos los vinos <Icon name="arrow" size={16} />
                    </Link>
                  </div>
                )}

                {articulos.length > 0 && (
                  <section aria-labelledby={`${id}-blog`} className={styles.blog}>
                    <h2 id={`${id}-blog`} className={styles.titulo}>
                      En el blog
                    </h2>
                    <ul className={styles.articulos}>
                      {articulos.map((a) => (
                        <li key={a.slug}>
                          <Link href={`/blog/${a.slug}`} className={styles.articulo} onClick={cerrar} data-resultado>
                            <span className={styles.articuloCat}>{a.categoria}</span>
                            <span className={styles.articuloTitulo}>{a.titulo}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

function Resultado({ vino, onIr }: { vino: VinoBuscable; onIr: () => void }) {
  const meta = [vino.tipoLabel, vino.uva && !vino.nombre.toLowerCase().includes(vino.uva.toLowerCase()) ? vino.uva : null, vino.region].filter(Boolean).join(" · ");
  return (
    <li className={`${styles.fila} ${vino.disponible ? "" : styles.agotado}`}>
      <Link href={`/vinos/${vino.slug}`} className={styles.enlace} onClick={onIr} data-resultado>
        <span className={styles.foto}>
          {vino.imagen && (
            // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas (scripts/build-photos.mjs)
            <img src={vino.imagen} alt="" width={44} height={60} loading="lazy" decoding="async" />
          )}
        </span>
        <span className={styles.lineas}>
          <span className={styles.nombre}>{vino.nombre}</span>
          <span className={styles.meta}>
            {meta}
            {vino.audio && (
              <span className={styles.voz}>
                <Icon name="audio" size={12} /> Rafa
              </span>
            )}
          </span>
          <span className={styles.seleccion}>{etiquetaSeleccion(vino.seleccion)}</span>
        </span>
      </Link>
      <span className={styles.lado}>
        <span className={styles.precio}>{formatMXN(vino.precioCentavos)}</span>
        {vino.disponible ? <AgregarVino slug={vino.slug} nombre={vino.nombre} /> : <span className={styles.nota}>Agotado</span>}
      </span>
    </li>
  );
}
