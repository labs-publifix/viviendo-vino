import Link from "next/link";
import { pistaDe } from "@/lib/audio/pista";
import type { Wine } from "@/lib/catalog/types";
import { AgregarVino } from "./AgregarVino";
import { BottlePlaceholder } from "./BottlePlaceholder";
import { Price } from "./Price";
import { MonoTag } from "./Typography";
import styles from "./WineCard.module.css";
import { EscucharRafa } from "./voz/Voz";

// Tarjeta de vino (Manual · 12). Venta por botella (15 dic 2026): "Agregar" pone una botella en el carrito. Agotado:
// atenuada y sin botón.

export type WineCardState = "default" | "sold-out";

export function WineCard({ wine, state = wine.available ? "default" : "sold-out", href }: { wine: Wine; state?: WineCardState; href?: string }) {
  const dimmed = state === "sold-out";
  const pista = pistaDe(wine);
  const title = href ? (
    <Link href={href} className={styles.titleLink}>
      {wine.name}
    </Link>
  ) : (
    wine.name
  );

  return (
    <article className={`${styles.card} ${dimmed ? styles.dimmed : ""}`}>
      <div className={styles.media}>
        {wine.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas (scripts/build-photos.mjs)
          <img src={wine.imageUrl} alt={wine.name} width={880} height={1184} loading="lazy" decoding="async" className={styles.photo} />
        ) : (
          <BottlePlaceholder kind={wine.category === "espumosos" ? "sparkling" : "still"} label={wine.name} />
        )}
        {pista && <EscucharRafa pista={pista} />}
        {wine.rating && (
          <span className={styles.puntos}>
            {wine.rating.points}
            <small>
              <span aria-hidden="true">pts</span>
              <span className="vv-sr-only"> de 100 puntos</span>
            </small>
          </span>
        )}
      </div>

      <div className={styles.body}>
        <MonoTag>
          {wine.producer} · {wine.selectionName}
        </MonoTag>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.desc}>{wine.description}</p>

        <div className={styles.foot}>
          <Price cents={wine.priceCents} compareCents={wine.compareAtCents} size="sm" />
          {state === "sold-out" ? <p className={styles.note}>Agotado por ahora</p> : <AgregarVino slug={wine.slug} nombre={wine.name} stock={wine.stock} />}
        </div>
      </div>
    </article>
  );
}

/** Esqueleto mientras carga el catálogo. */
export function WineCardSkeleton() {
  return (
    <div className={`${styles.card} ${styles.skeleton}`} aria-hidden="true">
      <div className={styles.media} />
      <div className={styles.body}>
        <span className={styles.bar} style={{ width: "40%" }} />
        <span className={styles.bar} style={{ width: "80%", height: 18 }} />
        <span className={styles.bar} style={{ width: "95%" }} />
        <span className={styles.bar} style={{ width: "60%" }} />
      </div>
    </div>
  );
}
