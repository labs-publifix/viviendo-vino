import { VerTodosVinos } from "@/app/_ui/VerTodosVinos";
import { ButtonLink } from "@/app/_ui/Button";
import { PaginaCargando } from "@/app/_ui/PaginaCargando";
import { pistaDe } from "@/lib/audio/pista";
import { EscucharRafa, VozDeRafa } from "@/app/_ui/voz/Voz";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BottlePlaceholder } from "@/app/_ui/BottlePlaceholder";
import { AgregarVinoFicha } from "@/app/_ui/AgregarVino";
import { EntregaEstimada } from "@/app/_ui/EntregaEstimada";
import { Icon } from "@/app/_ui/Icon";
import { KitsPrearmados } from "@/app/_ui/KitsPrearmados";
import { Price } from "@/app/_ui/Price";
import { MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { WineCard } from "@/app/_ui/WineCard";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog, getWine } from "@/lib/catalog/repo";
import { CATEGORY_LABELS, TYPE_LABELS } from "@/lib/catalog/types";
import { getEnvioPublico } from "@/lib/envio/repo";
import { notaEnvio } from "@/lib/envio/rules";
import { formatMXN } from "@/lib/money";
import { recortar, seo, urlAbsoluta } from "@/lib/seo";
import { JsonLd } from "@/app/_ui/JsonLd";
import { envioOferta, grafo, ID_NEGOCIO, migas, POLITICA_DEVOLUCION } from "@/lib/jsonld";
import { SITE_URL } from "@/lib/site";
import styles from "./ficha.module.css";
import { etiquetaSeleccion } from "@/lib/seleccion";

// Ficha de vino (Fundamentos §3, 03): dato, opinión y con qué vinos de su selección se puede mezclar.

const CLOSED = "__tienda-cerrada__";

export async function generateStaticParams() {
  // Producción con la tienda cerrada: un parámetro de relleno que responde 404 sin tocar la base.
  if (!storeEnabled()) return [{ slug: CLOSED }];
  const { wines } = await getCatalog();
  return wines.map((w) => ({ slug: w.slug }));
}

async function load(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  if (!storeEnabled() || slug === CLOSED) notFound();
  const { catalog, wine } = await getWine(slug);
  if (!wine) notFound();
  return { catalog, wine };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { wine } = await load(params);
  return seo({
    titulo: `${wine.name} · Viviendo Vino`,
    descripcion: `${recortar(wine.description, 100)} ${formatMXN(wine.priceCents)} por botella. Compra desde 1 botella, con envío a todo México.`,
    ruta: `/vinos/${wine.slug}`,
    // Para compartir, sin precio: las redes guardan la tarjeta por semanas.
    descripcionSocial: recortar(`${wine.description} Desde 1 botella, con envío a todo México.`, 200),
  });
}

// Dentro de <Suspense>: al renovarse la marquesina o el catálogo la página se regenera sin conocer el slug,
// y leer params fuera de un límite de Suspense hacía que respondiera 500.
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<PaginaCargando />}>
      <FichaVino params={params} />
    </Suspense>
  );
}

async function FichaVino({ params }: { params: Promise<{ slug: string }> }) {
  const { catalog, wine } = await load(params);
  // Más de su misma selección (llegan en el mismo envío). Primero los de su mismo tipo; se muestran 4.
  const sameSelection = catalog.wines.filter((w) => w.selection === wine.selection && w.slug !== wine.slug);
  const related = [...sameSelection.filter((w) => w.category === wine.category), ...sameSelection.filter((w) => w.category !== wine.category)].slice(0, 4);
  const kits = catalog.kits.filter((k) => k.items.some((i) => i.slug === wine.slug));
  const envio = await getEnvioPublico(catalog.selections.map((g) => g.id));
  const envioUna = notaEnvio({ subtotalCentavos: wine.priceCents, botellas: 1 }, envio.umbralCentavos, envio.tablas[wine.selection] ?? []);

  const facts = [
    { label: "Tipo", value: TYPE_LABELS[wine.type] },
    { label: "Uva", value: wine.grape },
    { label: "Región", value: wine.region },
    { label: "Denominación", value: wine.appellation },
    { label: "Añada", value: wine.vintage ? String(wine.vintage) : null },
    { label: "Productor", value: wine.producer },
    { label: "Calificación", value: wine.rating ? `${wine.rating.points} de 100 puntos${wine.rating.source ? ` · ${wine.rating.source}` : ""}` : null },
    { label: "Selección", value: wine.selectionName },
    { label: "Botella", value: `${wine.volumeMl} ml` },
  ].filter((f): f is { label: string; value: string } => Boolean(f.value));

  const url = `${SITE_URL}/vinos/${wine.slug}`;
  const jsonLd = grafo(
    {
      "@type": "Product",
      "@id": `${url}#producto`,
      name: wine.name,
      description: wine.description,
      sku: wine.slug,
      url,
      category: CATEGORY_LABELS[wine.category],
      brand: { "@type": "Brand", name: wine.producer },
      ...(wine.imageUrl ? { image: urlAbsoluta(wine.imageUrl) } : {}),
      ...(wine.award ? { award: wine.award } : {}),
      additionalProperty: facts.map((f) => ({ "@type": "PropertyValue", name: f.label, value: f.value })),
      offers: {
        "@type": "Offer",
        url,
        price: (wine.priceCents / 100).toFixed(2),
        priceCurrency: "MXN",
        availability: wine.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        itemCondition: "https://schema.org/NewCondition",
        // Se vende por botella, desde 1 (el envío de una botella sola es el de la tabla vigente).
        eligibleQuantity: { "@type": "QuantitativeValue", minValue: 1, unitText: "botella" },
        seller: { "@id": ID_NEGOCIO },
        ...(envioUna.cobroCentavos !== null ? { shippingDetails: envioOferta(envioUna.cobroCentavos) } : {}),
        hasMerchantReturnPolicy: POLITICA_DEVOLUCION,
      },
    },
    migas([
      ["Inicio", "/"],
      ["Vinos", "/vinos"],
      [wine.name, `/vinos/${wine.slug}`],
    ]),
  );

  const pista = pistaDe(wine);

  return (
    <div className={styles.page}>
      <JsonLd data={jsonLd} />

      <nav aria-label="Ruta" className={styles.crumbs}>
        <ol>
          <li>
            <Link href="/vinos">Vinos</Link>
          </li>
          <li>
            <Link href={`/vinos#${wine.category}`}>{CATEGORY_LABELS[wine.category]}</Link>
          </li>
          <li aria-current="page">{wine.name}</li>
        </ol>
      </nav>

      <article className={styles.main}>
        <div className={styles.media}>
          {wine.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas (scripts/build-photos.mjs)
            <img src={wine.imageUrl} alt={wine.name} width={880} height={1184} fetchPriority="high" className={styles.photo} />
          ) : (
            <BottlePlaceholder kind={wine.category === "espumosos" ? "sparkling" : "still"} label={wine.name} />
          )}
          {pista && <EscucharRafa pista={pista} origen="foto" />}
        </div>

        <div className={styles.info}>
          <MonoTag>
            {wine.producer} · {TYPE_LABELS[wine.type]} · {etiquetaSeleccion(wine.selectionName)}
          </MonoTag>
          <h1 className={styles.title}>{wine.name}</h1>
          {wine.rating && (
            <p className={styles.puntos}>
              <strong>{wine.rating.points}</strong>
              <span>
                de 100 puntos
                {wine.rating.source && <small>{wine.rating.source}</small>}
              </span>
            </p>
          )}
          {wine.award && (
            <p className={styles.award}>
              <Icon name="check" size={14} /> {wine.award}
            </p>
          )}
          <p className={styles.desc}>{wine.description}</p>
          {pista && <VozDeRafa pista={pista} texto={wine.audio?.texto ?? null} />}

          <div className={styles.buy}>
            <div className={styles.priceRow}>
              <Price cents={wine.priceCents} compareCents={wine.compareAtCents} size="lg" />
              <span className={styles.per}>por botella</span>
            </div>
            <p className={styles.compat}>
              Es de la selección <strong>{wine.selectionName}</strong>. Lleva desde 1 botella; con {formatMXN(envio.umbralCentavos)} o más de esta selección,
              el envío es gratis.
            </p>
            {wine.available ? (
              <AgregarVinoFicha slug={wine.slug} nombre={wine.name} stock={wine.stock} />
            ) : (
              <p className={styles.soldOut}>Agotado por ahora. Elige otro vino de la selección o recorre el catálogo.</p>
            )}
            {/* Siempre un paso siguiente: si el vino está agotado, este es el botón principal. */}
            <ButtonLink href="/vinos" variant={wine.available ? "secondary" : "primary"} size="lg" block>
              Ver todos los vinos <Icon name="arrow" size={18} />
            </ButtonLink>
            {wine.available && <EntregaEstimada />}
            <ul className={styles.perks}>
              <li>
                <Icon name="truck" size={18} /> Envío gratis desde {formatMXN(envio.umbralCentavos)} por selección
              </li>
              <li>
                <Icon name="box" size={18} /> Desde 1 botella, hasta {envio.maxBotellas} por compra
              </li>
            </ul>
          </div>

          <dl className={styles.facts}>
            {facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </article>

      {related.length > 0 && (
        <section className={styles.related} aria-labelledby="misma-seleccion">
          <NumberedLabel>{wine.selectionName}</NumberedLabel>
          <h2 id="misma-seleccion" className={styles.relatedTitle}>
            De la misma selección.
          </h2>
          <ul className={styles.grid}>
            {related.map((w) => (
              <li key={w.slug}>
                <WineCard
                  wine={w}
                  state={w.available ? "default" : "sold-out"}
                  href={`/vinos/${w.slug}`}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <VerTodosVinos pregunta="¿Buscas algo distinto?" />

      {kits.length > 0 && (
        <section className={styles.related} aria-labelledby="en-kits">
          <NumberedLabel>Kits prearmados</NumberedLabel>
          <h2 id="en-kits" className={styles.relatedTitle}>
            Viene en {kits.length === 1 ? "este kit" : "estos kits"}.
          </h2>
          <div className={styles.kits}>
            <KitsPrearmados kits={kits} selections={catalog.selections} wines={catalog.wines} envio={envio} />
          </div>
        </section>
      )}
    </div>
  );
}
