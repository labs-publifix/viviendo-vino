import Link from "next/link";
import { pistaDe } from "@/lib/audio/pista";
import type { Wine } from "@/lib/catalog/types";
import { etiquetaSeleccion } from "@/lib/seleccion";
import { AgregarVino } from "@/app/_ui/AgregarVino";
import { Price } from "@/app/_ui/Price";
import { VozDeRafa } from "@/app/_ui/voz/Voz";
import styles from "./article.module.css";

// La voz de Rafa dentro de un artículo (16 dic 2026). En el Markdown, un párrafo con solo [[rafa:slug-del-vino]] se
// vuelve esta tarjeta: el audio de Rafa sobre ese vino (se mide con origen "blog") y, debajo, el vino con su precio
// y "Agregar". Si el vino no tiene audio, queda solo la fila del vino; si no existe en el catálogo, no se pinta nada.
export function VozEnArticulo({ wine }: { wine: Wine | undefined }) {
  if (!wine) return null;
  const pista = pistaDe(wine);
  const fila = (
    <div className={styles.vozVino}>
      <Link href={`/vinos/${wine.slug}`} className={styles.vozVinoEnlace}>
        {wine.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas (scripts/build-photos.mjs)
          <img src={wine.imageUrl} alt="" width={44} height={60} loading="lazy" decoding="async" />
        )}
        <span>
          <span className={styles.vozVinoNombre}>{wine.name}</span>
          <span className={styles.vozVinoSel}>{etiquetaSeleccion(wine.selectionName)}</span>
        </span>
      </Link>
      <span className={styles.vozVinoCompra}>
        <Price cents={wine.priceCents} compareCents={wine.compareAtCents} size="sm" />
        {wine.available ? <AgregarVino slug={wine.slug} nombre={wine.name} stock={wine.stock} /> : <span className={styles.vozVinoAgotado}>Agotado por ahora</span>}
      </span>
    </div>
  );
  return (
    <div className={styles.vozArticulo}>
      {pista ? (
        <VozDeRafa pista={pista} texto={wine.audio?.texto ?? null} origen="blog" titulo={`Escucha a Rafa: ${wine.name}`}>
          {fila}
        </VozDeRafa>
      ) : (
        fila
      )}
    </div>
  );
}

/** Parte el HTML de un artículo en trozos de texto y marcadores [[rafa:slug]] (cada uno en su propio párrafo). */
export function partesConVoz(html: string): ({ html: string } | { rafa: string })[] {
  const partes: ({ html: string } | { rafa: string })[] = [];
  const re = /<p>\[\[rafa:([a-z0-9-]{1,120})\]\]<\/p>\n?/g;
  let desde = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m.index > desde) partes.push({ html: html.slice(desde, m.index) });
    partes.push({ rafa: m[1] });
    desde = m.index + m[0].length;
  }
  if (desde < html.length) partes.push({ html: html.slice(desde) });
  return partes;
}
