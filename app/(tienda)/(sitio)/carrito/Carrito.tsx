"use client";

import Link from "next/link";
import { AyudaPedido } from "@/app/_ui/AyudaPedido";
import { BottlePlaceholder } from "@/app/_ui/BottlePlaceholder";
import { Button, ButtonLink } from "@/app/_ui/Button";
import { EntregaEstimada } from "@/app/_ui/EntregaEstimada";
import { EnvioGratisBarra } from "@/app/_ui/EnvioGratisBarra";
import { Icon } from "@/app/_ui/Icon";
import { Notice } from "@/app/_ui/Notice";
import { Price } from "@/app/_ui/Price";
import { QuantityStepper } from "@/app/_ui/QuantityStepper";
import { Savings } from "@/app/_ui/Savings";
import { SeguirComprando } from "@/app/_ui/SeguirComprando";
import { Heading, MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { cantidadDe } from "@/lib/cart/lineas";
import { cart, useCart } from "@/lib/cart/store";
import { useCartValidation } from "@/lib/cart/useCartValidation";
import { stockMessage } from "@/lib/kit/rules";
import { formatMXNCuenta, kitSavingsCents } from "@/lib/money";
import { useHydrated } from "@/lib/use-hydrated";
import styles from "./carrito.module.css";
import { etiquetaSeleccion } from "@/lib/seleccion";

// Carrito por botella (15 dic 2026): las botellas viven en el navegador; nombres, precios, envío de cada selección,
// total y existencias los revisa el servidor con la base (/api/carrito/validar) cada vez que el carrito cambia o se
// vuelve a abrir. Se agrupa por selección: cada una es un envío, con su barra hacia el envío gratis.

export type VinoCarrito = {
  slug: string;
  name: string;
  producer: string;
  selection: string;
  selectionName: string;
  priceCents: number;
  compareAtCents: number | null;
  imageUrl: string | null;
  stock: number | null;
};

type Grupo = {
  selection: string;
  selectionName: string;
  /** `totalCents`: el del servidor (precio de la base × cantidad) en cuanto responde; mientras, el del catálogo. */
  lineas: { vino: VinoCarrito | undefined; slug: string; quantity: number; priceCents: number | null; totalCents: number | null }[];
  botellas: number;
  subtotalCents: number;
  envio: { gratis: boolean; clienteCentavos: number; faltaCentavos: number } | null;
};

export function Carrito({ wines, umbralCentavos, maxBotellas }: { wines: VinoCarrito[]; umbralCentavos: number; maxBotellas: number }) {
  const hydrated = useHydrated();
  const { lineas, botellas } = useCart();
  const validation = useCartValidation(lineas, hydrated);
  const bySlug = new Map(wines.map((w) => [w.slug, w]));

  if (!hydrated) {
    return (
      <div className={styles.page}>
        <Intro />
        <p className={styles.loading} role="status">
          Cargando tu carrito…
        </p>
      </div>
    );
  }

  if (lineas.length === 0) {
    return (
      <div className={styles.page}>
        <Intro />
        <div className={styles.empty}>
          <Icon name="cart" size={32} />
          <p className={styles.emptyTitle}>Tu mesa todavía está vacía.</p>
          <p className={styles.emptyText}>Empieza por la selección de Rafa: desde 1 botella, o con uno de sus kits.</p>
          <div className={styles.emptyActions}>
            <ButtonLink href="/vinos" size="lg">
              Ver todos los vinos
            </ButtonLink>
            <ButtonLink href="/vinos#kits" variant="secondary" size="lg">
              Ver kits
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  const ready = validation.status === "done" && validation.carrito !== null;
  const c = validation.carrito;
  // Grupos del servidor (con envío) si ya respondió; mientras, agrupados aquí con los datos del catálogo.
  const grupos: Grupo[] =
    ready && c && c.grupos.length > 0
      ? c.grupos.map((g) => ({
          selection: g.selection,
          selectionName: g.selectionName ?? bySlug.get(g.lines[0]?.slug ?? "")?.selectionName ?? "",
          lineas: g.lines.map((l) => ({ vino: bySlug.get(l.slug ?? ""), slug: l.slug ?? "", quantity: l.quantity, priceCents: l.priceCents, totalCents: l.subtotalCents })),
          botellas: g.botellas,
          subtotalCents: g.subtotalCents,
          envio: g.envio,
        }))
      : agrupar(lineas, bySlug);
  // El umbral con el que se cobra (servidor); el de la página solo mientras responde.
  const umbral = ready && c ? c.umbralCentavos : umbralCentavos;
  const sinExistencias = ready && c ? c.stockIssues : [];
  const errorCarrito = ready && c && !c.ok ? (c.error ?? null) : null;
  const allValid = ready && !!c && c.ok && sinExistencias.length === 0;
  const ahorro = kitSavingsCents(lineas.flatMap((l) => { const w = bySlug.get(l.slug); return w ? [{ quantity: l.quantity, priceCents: w.priceCents, compareAtCents: w.compareAtCents }] : []; }));

  return (
    <div className={styles.page}>
      <Intro />
      <div className={styles.seguir}>
        <SeguirComprando />
      </div>

      {sinExistencias.length > 0 && (
        <div className={styles.notice}>
          <Notice kind="aviso" title="Algunas botellas ya no alcanzan.">
            {sinExistencias.map((i) => `${stockMessage(i.name, i.left)} Tienes ${i.requested} en tu carrito.`).join(" ")} Baja la cantidad para continuar.
          </Notice>
        </div>
      )}
      {errorCarrito && (
        <div className={styles.notice}>
          <Notice kind="error" title="Tu carrito necesita un cambio.">
            {errorCarrito}
          </Notice>
        </div>
      )}

      <div className={styles.layout}>
        <div className={styles.grupos}>
          {grupos.length > 1 && (
            <p className={styles.envios}>
              <Icon name="box" size={18} /> Tu compra llega en {grupos.length} envíos, uno por selección. Pagas todo en un solo cobro.
            </p>
          )}
          {grupos.map((g, i) => (
            <section key={g.selection} className={styles.grupo} aria-labelledby={`grupo-${i}`}>
              <header className={styles.grupoHead}>
                <div>
                  <MonoTag>{grupos.length > 1 ? `Envío ${i + 1} de ${grupos.length}` : "Tu envío"}</MonoTag>
                  <h2 id={`grupo-${i}`} className={styles.grupoTitulo}>
                    {etiquetaSeleccion(g.selectionName)}
                  </h2>
                </div>
                <p className={styles.grupoEnvio}>
                  {g.envio === null ? "Envío —" : g.envio.gratis ? <span className={styles.gratis}>Envío gratis</span> : `Envío ${formatMXNCuenta(g.envio.clienteCentavos)}`}
                </p>
              </header>
              <EnvioGratisBarra subtotalCentavos={g.subtotalCents} umbralCentavos={umbral} />
              <ul className={styles.lineas}>
                {g.lineas.map((l) => {
                  const w = l.vino;
                  const nombre = w?.name ?? "Vino no disponible";
                  const problema = sinExistencias.find((s) => s.slug === l.slug);
                  const tope = Math.min(maxBotellas - (botellas - l.quantity), typeof w?.stock === "number" ? w.stock : maxBotellas);
                  return (
                    <li key={l.slug} className={styles.linea}>
                      <div className={styles.foto}>
                        {w?.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas (scripts/build-photos.mjs)
                          <img src={w.imageUrl} alt="" width={88} height={118} loading="lazy" decoding="async" />
                        ) : (
                          <BottlePlaceholder kind="still" label={nombre} />
                        )}
                      </div>
                      <div className={styles.lineaInfo}>
                        {w ? (
                          <Link href={`/vinos/${w.slug}`} className={styles.lineaNombre}>
                            {nombre}
                          </Link>
                        ) : (
                          <span className={styles.lineaNombre}>{nombre}</span>
                        )}
                        {(l.priceCents ?? w?.priceCents) != null && <span className={styles.lineaPrecio}>{formatMXNCuenta((l.priceCents ?? w?.priceCents) as number)} por botella</span>}
                        {problema && <span className={styles.lineaAviso}>{stockMessage(problema.name, problema.left)}</span>}
                      </div>
                      <div className={styles.lineaAcciones}>
                        <QuantityStepper
                          value={l.quantity}
                          label={nombre}
                          min={1}
                          canIncrement={l.quantity < tope}
                          onIncrement={() => cart.fijar(l.slug, cantidadDe(lineas, l.slug) + 1)}
                          onDecrement={() => cart.fijar(l.slug, cantidadDe(lineas, l.slug) - 1)}
                        />
                        <Button variant="link" onClick={() => cart.quitar(l.slug)} aria-label={`Quitar ${nombre} del carrito`}>
                          Quitar
                        </Button>
                      </div>
                      <span className={styles.lineaTotal}>{l.totalCents != null ? formatMXNCuenta(l.totalCents) : "—"}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <aside className={styles.summary} aria-labelledby="resumen-title">
          <h2 id="resumen-title" className={styles.summaryTitle}>
            Resumen
          </h2>
          <dl className={styles.rows}>
            <div>
              <dt>
                {botellas} {botellas === 1 ? "botella" : "botellas"}
              </dt>
              <dd>{ready && c ? <Price cents={c.subtotalCents} size="sm" unit="" /> : "—"}</dd>
            </div>
            <div>
              <dt>Envío{grupos.length > 1 ? ` (${grupos.length} envíos)` : ""}</dt>
              <dd className={ready && c && c.envioCents === 0 ? styles.included : undefined}>
                {ready && c ? (c.envioCents === 0 ? "Gratis" : <Price cents={c.envioCents} size="sm" unit="" />) : "—"}
              </dd>
            </div>
          </dl>
          <div className={styles.total} aria-live="polite">
            <span>Total</span>
            {ready && c ? <Price cents={c.totalCents} size="lg" /> : <span className={styles.calculating}>Calculando…</span>}
          </div>
          <EntregaEstimada />
          {ready && ahorro > 0 && (
            <p className={styles.savings}>
              <Savings cents={ahorro} />
            </p>
          )}
          {validation.status === "error" && <Notice kind="error">{validation.error} Recarga la página para intentar de nuevo.</Notice>}
          {allValid && (
            <p className={styles.stockOk} role="status">
              <Icon name="check" size={16} /> Existencias confirmadas
            </p>
          )}
          {allValid ? (
            <ButtonLink href="/checkout" size="lg" block>
              Continuar
            </ButtonLink>
          ) : (
            <Button size="lg" block disabled>
              {ready || validation.status === "error" ? "Corrige tu carrito para continuar" : "Revisando precios y existencias…"}
            </Button>
          )}
          <p className={styles.fine}>
            Envío gratis desde {formatMXNCuenta(umbralCentavos)} por selección. Hasta {maxBotellas} botellas por compra.
          </p>
          <ButtonLink href="/vinos" variant="secondary" block>
            Seguir comprando
          </ButtonLink>
          <p className={styles.fine}>Tu carrito se queda guardado mientras sigues viendo vinos.</p>
          <AyudaPedido />
        </aside>
      </div>
    </div>
  );
}

/** Agrupa por selección con los datos del catálogo (mientras responde el servidor; sin envío). */
function agrupar(lineas: readonly { slug: string; quantity: number }[], bySlug: ReadonlyMap<string, VinoCarrito>): Grupo[] {
  const out = new Map<string, Grupo>();
  for (const l of lineas) {
    const w = bySlug.get(l.slug);
    const key = w?.selection ?? "";
    const g = out.get(key) ?? { selection: key, selectionName: w?.selectionName ?? "", lineas: [], botellas: 0, subtotalCents: 0, envio: null };
    g.lineas.push({ vino: w, slug: l.slug, quantity: l.quantity, priceCents: w?.priceCents ?? null, totalCents: w ? w.priceCents * l.quantity : null });
    g.botellas += l.quantity;
    g.subtotalCents += (w?.priceCents ?? 0) * l.quantity;
    out.set(key, g);
  }
  return [...out.values()];
}

function Intro() {
  return (
    <header className={styles.intro}>
      <NumberedLabel>Carrito</NumberedLabel>
      <Heading level={1} size="section">
        Tu carrito.
      </Heading>
    </header>
  );
}
