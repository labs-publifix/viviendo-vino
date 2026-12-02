import type { Metadata } from "next";
import { seo } from "@/lib/seo";
import { JsonLd } from "@/app/_ui/JsonLd";
import { grafo, negocio, sitioWeb } from "@/lib/jsonld";
import Link from "next/link";
import { notFound } from "next/navigation";
import marca from "@/data/catalogo-marca.json";
import { ButtonLink } from "@/app/_ui/Button";
import { DarkBlock } from "@/app/_ui/DarkBlock";
import { Icon } from "@/app/_ui/Icon";
import { WineScanLink } from "@/app/_ui/WineScanLink";
import { KitCard } from "@/app/_ui/KitCard";
import { Price } from "@/app/_ui/Price";
import { Heading, MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog, kitMinimo } from "@/lib/catalog/repo";
import { KIT_IMAGES } from "@/lib/catalog/media";
import { formatMXN } from "@/lib/money";
import { SOCIAL } from "@/lib/social";
import { Descubre } from "./Descubre";
import styles from "./inicio.module.css";

// Portada de la tienda. Con STORE_OPEN=true, proxy.ts la muestra en "/".
export const metadata: Metadata = seo({
  titulo: "Vino en línea: arma tu kit de 6 botellas · Viviendo Vino",
  descripcion: "Arma tu kit de 6 botellas con vinos de distintas regiones: blancos, rosados, tintos y espumosos. El envío a todo México va incluido en el precio.",
  ruta: "/",
  tituloSocial: "Viviendo Vino · Arma tu kit de 6 botellas de vino",
});

const STEPS = [
  {
    title: "Elige tus vinos",
    text: "Cada vino es parte de una selección. La primera botella que agregas define la selección de tu kit.",
  },
  {
    title: "Llena tus 6 lugares",
    text: "Mezcla tintos, blancos, rosados y espumosos de la misma selección, y repite los que quieras. El armador te dice cuántas te faltan.",
  },
  {
    title: "Recíbelo en casa",
    text: "El precio que ves ya incluye el envío. Sin mínimos de compra y sin cargos al final.",
  },
];

export default async function TiendaInicio() {
  if (!storeEnabled()) notFound();
  const catalog = await getCatalog();
  const { selections, categories, kits } = catalog;
  const fromCents = kitMinimo(catalog) ?? 0;

  return (
    <>
      <JsonLd data={grafo(negocio(), sitioWeb())} />
      <DarkBlock aria-labelledby="hero-title" image={{
          src: "/img/hero/hero-rafa-720.webp",
          width: 1086,
          height: 1448,
          clean: true,
          srcSet: {
            avif: "/img/hero/hero-rafa-480.avif 480w, /img/hero/hero-rafa-720.avif 720w, /img/hero/hero-rafa-1086.avif 1086w",
            webp: "/img/hero/hero-rafa-480.webp 480w, /img/hero/hero-rafa-720.webp 720w, /img/hero/hero-rafa-1086.webp 1086w",
          },
          // Celular y tableta: a todo el ancho. Escritorio: el 42 % derecho del bloque.
          sizes: "(max-width: 1023px) 100vw, 42vw",
        }}>
        <div className={styles.hero}>
          <NumberedLabel tone="dark">Vinos exclusivos de Viviendo Vino</NumberedLabel>
          <h1 id="hero-title" className={styles.heroTitle}>
            Arma tu <em>kit.</em>
          </h1>
          <p className={styles.heroLede}>
            Seis botellas elegidas por ti, con el envío incluido en el precio. Kits desde {formatMXN(fromCents)}.
          </p>
          <div className={styles.heroActions}>
            <ButtonLink href="/arma-tu-kit" tone="dark" size="lg">
              Arma tu kit
            </ButtonLink>
            <ButtonLink href="/vinos" variant="secondary" tone="dark" size="lg">
              Ver los vinos
            </ButtonLink>
          </div>
          <WineScanLink tone="dark" className={styles.heroScan}>
            ¿Tienes una botella enfrente? Escanea su etiqueta
          </WineScanLink>
        </div>
      </DarkBlock>

      <section id="como-funciona" className={styles.section} aria-labelledby="como-title">
        <div className={styles.sectionHead}>
          <NumberedLabel n={1}>Cómo funciona</NumberedLabel>
          <Heading id="como-title">Seis botellas, una regla.</Heading>
          <p className={styles.lede}>Tu kit lleva vinos de una sola selección. Dentro de ella, mezclas como quieras.</p>
        </div>
        <ol className={styles.steps}>
          {STEPS.map((s, i) => (
            <li key={s.title} className={styles.step}>
              <span className={styles.stepNum} aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="selecciones-title">
        <div className={styles.sectionHead}>
          <NumberedLabel n={2}>{selections.length === 1 ? "La selección" : "Selecciones"}</NumberedLabel>
          <Heading id="selecciones-title">{selections.length === 1 ? "Nuestra selección." : "Elige por dónde empezar."}</Heading>
        </div>
        <ul className={styles.groups}>
          {selections.map((g) => (
            <li key={g.id} className={styles.group}>
              <div className={styles.groupHead}>
                <h3>{g.name}</h3>
                <MonoTag>
                  {g.wineCount} {g.wineCount === 1 ? "etiqueta" : "etiquetas"}
                </MonoTag>
              </div>
              {g.description && <p className={styles.groupDesc}>{g.description}</p>}
              <div className={styles.groupFoot}>
                <div>
                  <MonoTag>Kit de 6</MonoTag>
                  <p className={styles.range}>
                    {g.kitMinCents === g.kitMaxCents ? (
                      <Price cents={g.kitMinCents} size="md" />
                    ) : (
                      <>
                        <Price cents={g.kitMinCents} size="md" unit="" /> <span className={styles.rangeSep}>a</span>{" "}
                        <Price cents={g.kitMaxCents} size="md" />
                      </>
                    )}
                  </p>
                </div>
                <Link href={selections.length > 1 ? `/arma-tu-kit?seleccion=${g.id}` : "/arma-tu-kit"} className={styles.groupLink}>
                  Armar con {g.name} <Icon name="arrow" size={16} />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="cat-title">
        <div className={styles.sectionHead}>
          <NumberedLabel n={3}>El catálogo</NumberedLabel>
          <Heading id="cat-title">{categories.reduce((s, c) => s + c.wineCount, 0)} vinos para elegir.</Heading>
          <p className={styles.lede}>{marca.intro_portada}</p>
        </div>
        <ul className={styles.categories}>
          {categories.map((c) => (
            <li key={c.slug}>
              <Link href={`/vinos#${c.slug}`} className={styles.category}>
                <span className={styles.categoryName}>{c.name}</span>
                <span className={styles.categoryMeta}>
                  <MonoTag>
                    {c.wineCount} {c.wineCount === 1 ? "vino" : "vinos"} · desde {formatMXN(c.minPriceCents)} por botella
                  </MonoTag>
                </span>
                <Icon name="arrow" size={20} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {kits.length > 0 && (
        <section className={styles.section} aria-labelledby="kits-title">
          <div className={styles.sectionHead}>
            <NumberedLabel n={4}>Kits prearmados</NumberedLabel>
            <Heading id="kits-title">¿Sin tiempo?</Heading>
            <p className={styles.lede}>
              Elige entre las selecciones recomendadas por Viviendo Vino. Agrégala tal cual a tu carrito o personalízala en el
              armador.
            </p>
          </div>
          <div className={styles.kits}>
            {kits.map((k) => (
              <KitCard
                key={k.slug}
                name={k.name}
                selectionName={selections.find((g) => g.id === k.selection)?.name}
                lines={k.items}
                totalCents={k.totalCents}
                savingsCents={k.savingsCents}
                imageUrl={k.imageUrl ?? KIT_IMAGES[k.slug]}
                href={`/arma-tu-kit?kit=${k.slug}&agregar=1`}
                customizeHref={`/arma-tu-kit?kit=${k.slug}`}
              />
            ))}
          </div>
        </section>
      )}

      {/* 05 Wine Scan, 06 Quiz IA, Nosotros, Blog e Instagram (el espacio final antes del cierre va en Instagram). */}
      <Descubre />

      <DarkBlock aria-labelledby="cierre-title">
        <div className={styles.closing}>
          <h2 id="cierre-title" className={styles.closingTitle}>
            Tu caja, a tu <em>gusto.</em>
          </h2>
          <ButtonLink href="/arma-tu-kit" tone="dark" size="lg">
            Empieza tu kit
          </ButtonLink>
        </div>

        <section className={styles.social} aria-labelledby="redes-title">
          <h2 id="redes-title" className={styles.socialLabel}>
            Síguenos · la comunidad de Viviendo Vino
          </h2>
          <ul className={styles.socialList}>
            {SOCIAL.map((s, i) => (
              <li key={s.id}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={styles.socialRow}>
                  <span className={styles.socialNum} aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className={styles.socialIcon} aria-hidden="true">
                    <Icon name={s.id} size={28} />
                  </span>
                  <span className={styles.socialName}>{s.name}</span>
                  <span className={styles.socialMeta}>
                    {[s.handle, s.note].filter(Boolean).join(" · ") || "Síguenos"}
                    <span className="vv-sr-only"> (se abre en otra pestaña)</span>
                  </span>
                  <span className={styles.socialArrow} aria-hidden="true">
                    <Icon name="arrow" size={24} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </DarkBlock>
    </>
  );
}
