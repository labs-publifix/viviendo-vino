"use client";

import Link from "next/link";
import { useEffect, useId, useState, type RefObject } from "react";
import { AgregarVarias } from "@/app/_ui/AgregarVino";
import { Button, ButtonLink } from "@/app/_ui/Button";
import { EntregaEstimada } from "@/app/_ui/EntregaEstimada";
import { Icon } from "@/app/_ui/Icon";
import { Notice } from "@/app/_ui/Notice";
import { NumberedLabel } from "@/app/_ui/Typography";
import { VozDeRafa } from "@/app/_ui/voz/Voz";
import { carritoId } from "@/lib/cart/medicion";
import { formatMXN } from "@/lib/money";
import { track } from "@/lib/quiz/client";
import type { Afinar } from "@/lib/quiz/plan";
import type { ResultadoPlan, VinoResultado } from "@/lib/quiz/plan-result";
import { etiquetaSeleccion } from "@/lib/seleccion";
import { Compartir } from "./Compartir";
import { SaveProfile } from "./SaveProfile";
import styles from "./plan.module.css";

// Resultado del Quiz IA: un vino, por qué va con el plan, cuántas llevar con el envío a la vista, y dos alternativas.
// El vino aparece de inmediato; el porqué a la medida (IA) llega después. "compartido": quien abre el enlace de otra
// persona ve los mismos vinos y la invitación a hacer su quiz.

type Props = {
  result: ResultadoPlan;
  compartible: boolean;
  modo?: "propio" | "compartido";
  titleRef?: RefObject<HTMLHeadingElement | null>;
  afinar?: Afinar;
  afinando?: boolean;
  onAfinar?: (a: Afinar) => void;
  onRepetir?: () => void;
};

export function Resultado({ result, compartible, modo = "propio", titleRef, afinar, afinando, onAfinar, onRepetir }: Props) {
  const propio = modo === "propio";
  const quizId = compartible ? result.id : undefined;
  const p = result.principal;
  const [motivos, setMotivos] = useState<Record<string, string> | null>(null);
  const [esperando, setEsperando] = useState(propio && result.faltaTexto);
  const [botellas, setBotellas] = useState(result.sugeridas);
  const grupo = useId();
  const opcion = result.opciones.find((o) => o.botellas === botellas) ?? result.opciones[0];

  useEffect(() => {
    if (!propio) track("visita_compartida", { quiz_id: result.id });
  }, [propio, result.id]);

  // El porqué a la medida. Si tarda o falla, se queda el prearmado.
  useEffect(() => {
    if (!propio || !result.faltaTexto) return;
    const c = new AbortController();
    const limite = window.setTimeout(() => c.abort(), 12000);
    fetch("/api/quiz/texto", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quiz_id: result.id }), signal: c.signal })
      .then((x) => (x.ok ? x.json() : null))
      .then((j: { motivos?: { slug: string; motivo: string }[] | null } | null) => {
        if (j?.motivos) setMotivos(Object.fromEntries(j.motivos.map((m) => [m.slug, m.motivo])));
        setEsperando(false);
      })
      .catch(() => setEsperando(false));
    return () => {
      window.clearTimeout(limite);
      c.abort();
    };
  }, [propio, result.id, result.faltaTexto]);

  const motivo = (v: VinoResultado) => motivos?.[v.slug] ?? v.motivo;
  const alAgregar = () => track("carrito", { quiz_id: quizId, carrito_id: carritoId(true) ?? undefined });

  return (
    <section className={styles.resultado} aria-labelledby="resultado-titulo">
      <div className={styles.principal}>
        <Link href={`/vinos/${p.slug}`} className={styles.foto} tabIndex={-1} aria-hidden="true">
          {p.imagen ? (
            // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas del catálogo
            <img src={p.imagen} alt="" width={880} height={1184} fetchPriority="high" decoding="async" />
          ) : (
            <Icon name="glass" size={48} />
          )}
        </Link>

        <div className={styles.datos}>
          <header className={styles.cabeza}>
            <NumberedLabel>{result.titular}</NumberedLabel>
            <h1 ref={titleRef} tabIndex={-1} id="resultado-titulo" className={styles.nombre}>
              {p.nombre}
            </h1>
            <p className={styles.meta}>
              <strong>{formatMXN(p.precioCentavos)}</strong>
              {p.precioAntesCentavos && p.precioAntesCentavos > p.precioCentavos && (
                <s>
                  <span className="vv-sr-only">Antes </span>
                  {formatMXN(p.precioAntesCentavos)}
                </s>
              )}
              <span>{etiquetaSeleccion(p.seleccion)}</span>
            </p>
            {result.razones.length > 0 && (
              <ul className={styles.razones} aria-label="Por qué va con tu plan">
                {result.razones.map((x) => (
                  <li key={x}>
                    <Icon name="check" size={14} /> {x}
                  </li>
                ))}
              </ul>
            )}
          </header>

          {propio &&
            result.avisos.map((a) => (
              <Notice key={a} kind="info">
                {a}
              </Notice>
            ))}

          <div className={styles.motivo} aria-live="polite" aria-busy={esperando}>
            {esperando ? (
              <>
                <span className="vv-sr-only">Escribiendo por qué va con tu plan</span>
                <i />
                <i />
                <i />
              </>
            ) : (
              <p>{motivo(p)}</p>
            )}
          </div>

          {p.disponible && opcion ? (
            <div className={styles.compra}>
              <fieldset className={styles.cuantas}>
                <legend>¿Cuántas llevas?</legend>
                {result.opciones.map((o) => (
                  <label key={o.botellas} className={styles.cuanta}>
                    <input type="radio" name={grupo} value={o.botellas} checked={o.botellas === opcion.botellas} onChange={() => setBotellas(o.botellas)} />
                    <span className={styles.cuantaTexto}>
                      <b>{o.botellas === 1 ? "1 botella" : `${o.botellas} botellas`}</b>
                      {o.nota && <small className={o.envioCentavos === 0 ? styles.gratis : undefined}>{o.nota}</small>}
                    </span>
                    <span className={styles.cuantaTotal}>
                      <b>{formatMXN(o.totalCentavos)}</b>
                      <small>{o.envioCentavos === 0 ? "envío gratis" : `con envío de ${formatMXN(o.envioCentavos)}`}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <AgregarVarias items={[{ slug: p.slug, quantity: opcion.botellas }]} nombre={p.nombre} origen="quiz" size="lg" block onAgregado={alAgregar}>
                Agregar {opcion.botellas === 1 ? "1 botella" : `${opcion.botellas} botellas`} al carrito
              </AgregarVarias>
              <EntregaEstimada />
              <p className={styles.nota}>Si sumas otros vinos de la misma selección, el envío se calcula junto en tu carrito.</p>
            </div>
          ) : (
            <Notice kind="aviso">Este vino se agotó por ahora. Mira las otras opciones de abajo.</Notice>
          )}

          {result.pista && (
            <VozDeRafa pista={result.pista} texto={null} origen="quiz" titulo="Rafa te cuenta por qué lo eligió" />
          )}
          <div className={styles.enlaces}>
            <Link href={`/vinos/${p.slug}`} className={styles.ficha}>
              Ver la ficha completa <Icon name="arrow" size={16} />
            </Link>
            <Link href="/vinos" className={styles.ficha} onClick={() => track("ver_vinos", { quiz_id: quizId })}>
              Ver todos los vinos <Icon name="arrow" size={16} />
            </Link>
          </div>
        </div>
      </div>

      {result.alternativas.length > 0 && (
        <section className={styles.otras} aria-labelledby="otras-titulo">
          <h2 id="otras-titulo">{result.alternativas.length === 1 ? "Otra opción" : "Otras dos opciones"}</h2>
          <ul>
            {result.alternativas.map((v) => (
              <li key={v.slug} className={styles.otra}>
                <div className={styles.otraFoto}>
                  {v.imagen ? (
                    // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas del catálogo
                    <img src={v.imagen} alt="" width={880} height={1184} loading="lazy" decoding="async" />
                  ) : (
                    <Icon name="glass" size={28} />
                  )}
                </div>
                <div className={styles.otraDatos}>
                  <p className={styles.papel}>{v.papel}</p>
                  <h3>
                    <Link href={`/vinos/${v.slug}`}>{v.nombre}</Link>
                  </h3>
                  <p className={styles.otraMotivo}>{motivo(v)}</p>
                </div>
                <div className={styles.otraPie}>
                  <strong>{formatMXN(v.precioCentavos)}</strong>
                  {v.disponible ? (
                    <AgregarVarias items={[{ slug: v.slug, quantity: 1 }]} nombre={v.nombre} origen="quiz" variant="secondary" onAgregado={alAgregar}>
                      Agregar<span className="vv-sr-only"> {v.nombre} al carrito</span>
                    </AgregarVarias>
                  ) : (
                    <span className={styles.agotado}>Agotado</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={styles.catalogo}>
        <p>¿Quieres seguir viendo? Explora el catálogo completo, desde 1 botella.</p>
        <ButtonLink href="/vinos" variant="secondary" size="lg" onClick={() => track("ver_vinos", { quiz_id: quizId })}>
          Ver todos los vinos <Icon name="arrow" size={18} />
        </ButtonLink>
      </div>

      {propio ? (
        <div className={styles.despues}>
          {onAfinar && <AfinarResultado inicial={afinar} cargando={afinando} onAfinar={onAfinar} />}
          {compartible && <SaveProfile quizId={result.id} regalo={result.plan === "regalo"} />}
          <div className={styles.despuesFila}>
            {onRepetir && (
              <Button type="button" variant="secondary" onClick={onRepetir}>
                <Icon name="refresh" size={18} /> Buscar para otro plan
              </Button>
            )}
            {compartible && <Compartir id={result.id} perfil={result.perfil} />}
          </div>
        </div>
      ) : (
        <div className={styles.invitacion}>
          <h2>¿Y qué vino va con tu plan?</h2>
          <ButtonLink href="/quiz?origen=compartido" size="lg">
            Hacer mi quiz
          </ButtonLink>
        </div>
      )}
      <p className={styles.legal}>Disfruta con moderación. Venta y consumo solo para mayores de 18 años.</p>
    </section>
  );
}

const AFINAR: { id: keyof Afinar; titulo: string; opciones: [string, string][] }[] = [
  { id: "cafe", titulo: "¿Cómo tomas el café?", opciones: [["fuerte", "Negro y fuerte"], ["leche", "Con leche"], ["azucar", "Con azúcar"], ["no", "No tomo"]] },
  { id: "limonada", titulo: "¿Y la limonada?", opciones: [["acida", "Bien ácida"], ["equilibrada", "Equilibrada"], ["dulce", "Más dulce"]] },
  { id: "aroma", titulo: "¿Qué aroma te atrae más?", opciones: [["frutas_rojas", "Frutas rojas"], ["fruta_hueso", "Durazno y pera"], ["citricos_hierbas", "Cítricos y hierbas"], ["especias_chocolate", "Especias y chocolate"], ["flores", "Flores"]] },
];

/** Tres preguntas de gusto, opcionales, para mover el resultado sin empezar de nuevo. */
function AfinarResultado({ inicial, cargando, onAfinar }: { inicial?: Afinar; cargando?: boolean; onAfinar: (a: Afinar) => void }) {
  const [a, setA] = useState<Afinar>(inicial ?? {});
  const vacio = Object.keys(a).length === 0;
  return (
    <details className={styles.afinar}>
      <summary>
        <span>
          <b>Afinar mi resultado</b>
          <small>Tres preguntas rápidas sobre tus gustos.</small>
        </span>
        <Icon name="chevron" size={18} />
      </summary>
      <div className={styles.afinarCuerpo}>
        {AFINAR.map((q) => (
          <fieldset key={q.id}>
            <legend>{q.titulo}</legend>
            <div>
              {q.opciones.map(([id, texto]) => (
                <label key={id}>
                  <input type="radio" name={`afinar-${q.id}`} checked={a[q.id] === id} onChange={() => setA((x) => ({ ...x, [q.id]: id }))} />
                  <span>{texto}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <Button type="button" loading={cargando} disabled={vacio} onClick={() => onAfinar(a)}>
          Actualizar mi vino
        </Button>
      </div>
    </details>
  );
}
