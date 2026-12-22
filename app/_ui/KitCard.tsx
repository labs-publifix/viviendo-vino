import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { Price } from "./Price";
import { Savings } from "./Savings";
import { MonoTag } from "./Typography";
import styles from "./KitCard.module.css";

// Tarjeta de kit prearmado (Manual · 12) con sus botellas desglosadas. Venta por botella (15 dic 2026): son los
// kits prearmados; el botón (accion) pone todas sus botellas en el carrito.

export type KitLine = { name: string; quantity: number; priceCents: number };

export function KitCard({
  name,
  selectionName,
  lines,
  totalCents,
  savingsCents,
  imageUrl,
  accion,
  envio = "Envío gratis",
}: {
  name: string;
  /** Alias de la selección (aliado) a la que pertenece el kit. */
  selectionName?: string | null;
  lines: KitLine[];
  /** null mientras el servidor calcula el precio. */
  totalCents: number | null;
  /** "Ahorras $X" bajo el total si alguna botella tiene precio antes. */
  savingsCents?: number;
  /** Foto del kit. */
  imageUrl?: string;
  /** Botón para agregar el kit (AgregarVarias). */
  accion?: ReactNode;
  /** Nota de envío bajo las botellas. */
  envio?: string;
}) {
  return (
    <article className={`${styles.card} ${imageUrl ? styles.withImage : ""}`}>
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas (scripts/build-home-images.mjs)
        <img src={imageUrl} alt={`Kit ${name}: ${lines.map((l) => `${l.quantity} ${l.name}`).join(", ")}`} width={880} height={660} loading="lazy" decoding="async" className={styles.photo} />
      )}
      <header className={styles.head}>
        <div>
          <MonoTag>
            <Icon name="box" size={14} /> Kit de {lines.reduce((s, l) => s + l.quantity, 0)}{selectionName ? ` · ${selectionName}` : ""}
          </MonoTag>
          <h3 className={styles.title}>{name}</h3>
        </div>
        {totalCents === null ? (
          <span className={styles.pending}>—</span>
        ) : savingsCents ? (
          <span className={styles.priceStack}>
            <Price cents={totalCents} size="md" />
            <Savings cents={savingsCents} />
          </span>
        ) : (
          <Price cents={totalCents} size="md" />
        )}
      </header>

      <ul className={styles.lines}>
        {lines.map((l) => (
          <li key={`${l.name}-${l.quantity}`}>
            <span className={styles.qty}>{l.quantity}×</span>
            <span className={styles.name}>{l.name}</span>
          </li>
        ))}
      </ul>

      <footer className={styles.foot}>
        <span className={styles.shipping}>{envio}</span>
        {accion && <div className={styles.actions}>{accion}</div>}
      </footer>
    </article>
  );
}
