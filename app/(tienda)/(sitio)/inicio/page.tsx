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
import { KitsPrearmados } from "@/app/_ui/KitsPrearmados";
import { Heading, MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog } from "@/lib/catalog/repo";
import { getEnvioPublico } from "@/lib/envio/repo";
import { formatMXN } from "@/lib/money";
import { SOCIAL } from "@/lib/social";
import { Descubre } from "./Descubre";
import styles from "./inicio.module.css";

// Portada de la tienda. Con STORE_OPEN=true, proxy.ts la muestra en "/".
export const metadata: Metadata = seo({
  titulo: "La selección de vinos de Rafa Aguirre · Viviendo Vino",
  descripcion: "Vinos de distintas regiones elegidos por Rafa Aguirre, con más de 20 años en el mundo del vino. Desde 1 botella, con envío a todo México.",
  ruta: "/",
  tituloSocial: "Viviendo Vino · La selección de Rafa Aguirre",
});

// Venta por botella (15 dic 2026). El umbral del envío gratis sale de la configuración vigente.
const pasos = (umbral: string, max: number) => [
  {
    title: "Rafa elige",
    text: "Busca bodegas con identidad y vinos con algo que contar. Cada uno pasa por sus criterios: calidad, autenticidad, origen y personalidad.",
  },
  {
    title: "Tú eliges",
    text: `Una botella o varias, hasta ${max} por compra. Mezcla tintos, blancos, rosados y espumosos de las selecciones que quieras.`,
  },
  {
    title: "Llega a tu mesa",
    text: `Pagas en un solo cobro y cada selección viaja en su propio envío, gratis desde ${umbral}. Lo demás es descorchar y compartir.`,
  },
];

export default async function TiendaInicio() {
  if (!storeEnabled()) notFound();
  const catalog = await getCatalog();
  const { selections, categories, kits, wines } = catalog;
  const envio = await getEnvioPublico(selections.map((g) => g.id));
  const umbral = formatMXN(envio.umbralCentavos);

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
          <NumberedLabel tone="dark">La selección de Rafa Aguirre</NumberedLabel>
          <h1 id="hero-title" className={styles.heroTitle}>
            Vinos que vale la pena <em>descubrir.</em>
          </h1>
          <p className={styles.heroLede}>
            Rafa lleva más de 20 años recorriendo bodegas en seis países. Esta es su selección para compartir contigo: vinos de
            distintas regiones, cada uno con algo que contar.
          </p>
          <p className={styles.heroNote}>Desde 1 botella · Envío gratis desde {umbral} por selección</p>
          <div className={styles.heroActions}>
            <ButtonLink href="/vinos" tone="dark" size="lg">
              Descubre la selección
            </ButtonLink>
            <ButtonLink href="/vinos#kits" variant="secondary" tone="dark" size="lg">
              Kits de 6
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
          <Heading id="como-title">Así llega a tu mesa.</Heading>
          <p className={styles.lede}>Del criterio de Rafa a tu copa, en tres pasos.</p>
        </div>
        <ol className={styles.steps}>
          {pasos(umbral, envio.maxBotellas).map((s, i) => (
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
                  <MonoTag>Envío gratis desde {umbral}</MonoTag>
                  <p className={styles.groupInvite}>Desde 1 botella. Mezcla sus vinos como quieras y combínalos con otras selecciones.</p>
                </div>
                <Link href="/vinos" className={styles.groupLink}>
                  Ver sus vinos <Icon name="arrow" size={16} />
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
            <NumberedLabel n={4}>Kits de 6</NumberedLabel>
            <Heading id="kits-title">Seis botellas para una buena mesa.</Heading>
            <p className={styles.lede}>
              Combinaciones que Rafa armó para empezar: blancos para el calor, tintos para diario, burbujas para celebrar. Se
              agregan juntas y puedes sumar más vinos.
            </p>
          </div>
          <div className={styles.kits}>
            <KitsPrearmados kits={kits} selections={selections} wines={wines} envio={envio} />
          </div>
        </section>
      )}

      {/* 05 Wine Scan, 06 Quiz IA, Nosotros, Blog e Instagram (el espacio final antes del cierre va en Instagram). */}
      <Descubre />

      <DarkBlock aria-labelledby="cierre-title">
        <div className={styles.closing}>
          <h2 id="cierre-title" className={styles.closingTitle}>
            El vino se disfruta más cuando se <em>comparte.</em>
          </h2>
          <ButtonLink href="/vinos" tone="dark" size="lg">
            Ver vinos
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
