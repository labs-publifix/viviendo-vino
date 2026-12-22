import type { Metadata } from "next";
import { seo } from "@/lib/seo";
import { JsonLd } from "@/app/_ui/JsonLd";
import { grafo, negocio, sitioWeb } from "@/lib/jsonld";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/app/_ui/Button";
import { DarkBlock } from "@/app/_ui/DarkBlock";
import { Icon } from "@/app/_ui/Icon";
import { WineScanLink } from "@/app/_ui/WineScanLink";
import { etiquetaKits, KitsPrearmados } from "@/app/_ui/KitsPrearmados";
import { WineCard } from "@/app/_ui/WineCard";
import { vinosDestacados } from "@/lib/catalog/destacados";
import { etiquetaSeleccion } from "@/lib/seleccion";
import { Heading, MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog } from "@/lib/catalog/repo";
import { getEnvioPublico } from "@/lib/envio/repo";
import { formatMXN } from "@/lib/money";
import { SOCIAL } from "@/lib/social";
import { quizEnPortada } from "@/lib/tienda-config";
import { QuizPlan } from "../quiz/QuizPlan";
import { Descubre } from "./Descubre";
import styles from "./inicio.module.css";

// Portada de la tienda. Con STORE_OPEN=true, proxy.ts la muestra en "/".
export const metadata: Metadata = seo({
  titulo: "La selección de vinos de Rafa Aguirre · Viviendo Vino",
  descripcion: "Vinos de distintas regiones elegidos por Rafa Aguirre, con más de 20 años en el mundo del vino. Desde 1 botella, con envío a todo México.",
  ruta: "/",
  tituloSocial: "Viviendo Vino · La selección de Rafa Aguirre",
});

// Franja de confianza (reestructura del 16 dic 2026): cómo funciona, en una línea por punto. El umbral y el tope
// salen de la configuración vigente de envíos.
const confianza = (umbral: string, max: number) => [
  { icon: "bottle" as const, title: "Desde 1 botella", text: `Hasta ${max} por compra, de las selecciones que quieras.` },
  { icon: "truck" as const, title: `Envío gratis desde ${umbral}`, text: "Por selección. Debajo de ese monto, el envío se calcula en tu carrito." },
  { icon: "box" as const, title: "A todo México", text: "Llega en 3 a 7 días hábiles; cada selección, en su propio envío." },
];

export default async function TiendaInicio() {
  if (!storeEnabled()) notFound();
  const catalog = await getCatalog();
  const { selections, categories, kits, wines } = catalog;
  const envio = await getEnvioPublico(selections.map((g) => g.id));
  const umbral = formatMXN(envio.umbralCentavos);
  const destacados = vinosDestacados(wines);
  const conQuiz = await quizEnPortada();

  return (
    <>
      <JsonLd data={grafo(negocio(), sitioWeb())} />
      {/* Primer contacto: el Quiz IA (22 dic 2026). El hero de Rafa vuelve con un interruptor en Panel › Contenido. */}
      {conQuiz ? <QuizPlan origen="portada" /> : <HeroRafa />}

      <section id="como-funciona" className={styles.trust} aria-label="Cómo funciona">
        <ul className={styles.trustList}>
          {confianza(umbral, envio.maxBotellas).map((c) => (
            <li key={c.title} className={styles.trustItem}>
              <Icon name={c.icon} size={22} />
              <div>
                <p className={styles.trustTitle}>{c.title}</p>
                <p className={styles.trustText}>{c.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {destacados.length > 0 && (
        <section className={styles.section} aria-labelledby="destacados-title">
          <div className={styles.sectionHeadRow}>
            <div className={styles.sectionHead}>
              <NumberedLabel n={1}>Vinos destacados</NumberedLabel>
              <Heading id="destacados-title">Para empezar a descubrir.</Heading>
            </div>
            <Link href="/vinos" className={styles.groupLink}>
              Ver todos los vinos <Icon name="arrow" size={16} />
            </Link>
          </div>
          <ul className={styles.wines}>
            {destacados.map((w) => (
              <li key={w.slug}>
                <WineCard wine={w} href={`/vinos/${w.slug}`} />
              </li>
            ))}
          </ul>
          {/* Después de ver los destacados, el siguiente paso natural: el catálogo completo. */}
          <div className={styles.verTodos}>
            <ButtonLink href="/vinos" variant="secondary" size="lg">
              Ver todos los vinos <Icon name="arrow" size={18} />
            </ButtonLink>
            <MonoTag>
              {wines.filter((w) => w.available).length} vinos disponibles · desde 1 botella
            </MonoTag>
          </div>
        </section>
      )}

      <section className={styles.section} aria-labelledby="cat-title">
        <div className={styles.sectionHead}>
          <NumberedLabel n={2}>Por tipo</NumberedLabel>
          <Heading id="cat-title">Explora por tipo de vino.</Heading>
        </div>
        <ul className={styles.categories}>
          {categories.map((c) => (
            <li key={c.slug}>
              <Link href={`/vinos#${c.slug}`} className={styles.category}>
                <span className={styles.categoryName}>{c.name}</span>
                <span className={styles.categoryMeta}>
                  <MonoTag>Desde {formatMXN(c.minPriceCents)} por botella</MonoTag>
                </span>
                <Icon name="arrow" size={20} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="selecciones-title">
        <div className={styles.sectionHead}>
          <NumberedLabel n={3}>Selecciones</NumberedLabel>
          <Heading id="selecciones-title">Nuestras selecciones.</Heading>
          <p className={styles.lede}>
            Cada selección reúne los vinos de una bodega aliada, elegidos por Rafa. Mezcla las que quieras: cada una
            llega en su propio envío, gratis desde {umbral}.
          </p>
        </div>
        <ul className={`${styles.groups} ${selections.length === 1 ? styles.groupsUna : ""}`}>
          {selections.map((g) => (
            <li key={g.id} className={styles.group}>
              <div className={styles.groupHead}>
                <h3>{etiquetaSeleccion(g.name)}</h3>
                <MonoTag>
                  {g.wineCount} {g.wineCount === 1 ? "etiqueta" : "etiquetas"}
                </MonoTag>
              </div>
              {g.description && <p className={styles.groupDesc}>{g.description}</p>}
              <div className={styles.groupFoot}>
                <MonoTag>Envío gratis desde {umbral}</MonoTag>
                <Link href={`/vinos?seleccion=${g.id}#vinos`} className={styles.groupLink}>
                  Ver sus vinos <Icon name="arrow" size={16} />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {kits.length > 0 && (
        <section className={styles.section} aria-labelledby="kits-title">
          <div className={styles.sectionHead}>
            <NumberedLabel n={4}>{etiquetaKits(kits, envio.umbralCentavos)}</NumberedLabel>
            <Heading id="kits-title">¿Prefieres que Rafa elija?</Heading>
            <p className={styles.lede}>
              Botellas que Rafa combinó para empezar: blancos para el calor, tintos para diario, burbujas para
              celebrar. Se agregan juntas y puedes sumar más vinos.
            </p>
          </div>
          <div className={styles.kits}>
            <KitsPrearmados kits={kits} selections={selections} wines={wines} envio={envio} />
          </div>
          <div className={styles.verTodos}>
            <p className={styles.verTodosPregunta}>¿Prefieres elegir tú, botella por botella?</p>
            <ButtonLink href="/vinos" variant="secondary" size="lg">
              Ver todos los vinos <Icon name="arrow" size={18} />
            </ButtonLink>
          </div>
        </section>
      )}

      {/* 05 Wine Scan, 06 Quiz IA (solo si no está ya en el hero), Nosotros y Blog. */}
      <Descubre conQuiz={!conQuiz} />

      <DarkBlock aria-labelledby="cierre-title">
        <div className={styles.closing}>
          <h2 id="cierre-title" className={styles.closingTitle}>
            El vino se disfruta más cuando se <em>comparte.</em>
          </h2>
          <ButtonLink href="/vinos" tone="dark" size="lg">
            Ver todos los vinos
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

function HeroRafa() {
  return (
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
        <p className={styles.heroLede}>Más de 20 años recorriendo bodegas para elegir vinos con algo que contar.</p>
        <div className={styles.heroActions}>
          <ButtonLink href="/vinos" tone="dark" size="lg">
            Ver todos los vinos
          </ButtonLink>
          <WineScanLink tone="dark" className={styles.heroScan}>
            ¿Tienes una botella enfrente? Escanéala
          </WineScanLink>
        </div>
      </div>
    </DarkBlock>
  );
}
