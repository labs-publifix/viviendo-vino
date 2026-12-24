import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AgregarVino } from "@/app/_ui/AgregarVino";
import { ButtonLink } from "@/app/_ui/Button";
import { JsonLd } from "@/app/_ui/JsonLd";
import { Price } from "@/app/_ui/Price";
import { RAFA_QUOTE, RAFA_FACTS } from "@/lib/about";
import { AUTHOR, formatDate } from "@/lib/blog/meta";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog } from "@/lib/catalog/repo";
import { grafo, ID_NEGOCIO, migas } from "@/lib/jsonld";
import { seo } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { CAPITULOS, PAISES, SEIS, TIPO_LABEL, TOP100, type VinoTop } from "@/lib/top100/datos";
import { FECHA_TOP100, RUTA_TOP100, TITULO_TOP100 } from "@/lib/top100/meta";
import { Bandera } from "./Bandera";
import { DescargaRevista } from "./Descarga";
import { Lista, type EnTienda } from "./Lista";
import { Medir } from "./Medir";
import styles from "./top100.module.css";

// "Los 100 de Rafa 2026": artículo especial con el contenido de la revista digital. Ruta propia (gana sobre
// blog/[slug]). Textos y puntajes: lib/top100/vinos.json y la revista. Precio y existencias: catálogo en vivo.

const DESCRIPCION = "Los 100 vinos que Rafa Aguirre probó en 2026 y recomienda para 2027: puntajes, notas de cata y maridajes. Diecinueve se piden desde 1 botella.";
const OG = "/img/top100/og.jpg";
const URL_ARTICULO = `${SITE_URL}${RUTA_TOP100}`;

const base = seo({
  titulo: "Los 100 de Rafa 2026: el Top 100 de vinos de Rafa Aguirre",
  descripcion: DESCRIPCION,
  ruta: RUTA_TOP100,
  tituloSocial: TITULO_TOP100,
  imagen: { url: OG, alt: "Portada de la revista Los 100 de Rafa 2026, con una ilustración de Rafa Aguirre y una copa de vino" },
});
export const metadata: Metadata = {
  ...base,
  authors: [{ name: AUTHOR.name }],
  openGraph: { ...base.openGraph, type: "article", publishedTime: `${FECHA_TOP100}T09:00:00-06:00`, authors: [AUTHOR.name] },
};

const datos = () =>
  grafo(
    {
      "@type": "Article",
      "@id": `${URL_ARTICULO}#articulo`,
      headline: TITULO_TOP100,
      description: DESCRIPCION,
      image: `${SITE_URL}${OG}`,
      datePublished: `${FECHA_TOP100}T09:00:00-06:00`,
      dateModified: `${FECHA_TOP100}T09:00:00-06:00`,
      inLanguage: "es-MX",
      author: { "@type": "Person", name: AUTHOR.name, jobTitle: AUTHOR.role, url: `${SITE_URL}/nosotros` },
      publisher: { "@id": ID_NEGOCIO, "@type": "Organization", name: "Viviendo Vino", url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/email/logo-viviendo-vino.png` } },
      mainEntityOfPage: URL_ARTICULO,
      mainEntity: { "@id": `${URL_ARTICULO}#lista` },
    },
    {
      "@type": "ItemList",
      "@id": `${URL_ARTICULO}#lista`,
      name: TITULO_TOP100,
      numberOfItems: TOP100.length,
      itemListOrder: "https://schema.org/ItemListOrderAscending",
      itemListElement: TOP100.map((v) => ({
        "@type": "ListItem",
        position: v.lugar,
        name: [v.nombre, v.anada].filter(Boolean).join(" "),
        description: `${v.puntaje}/100. ${v.productor}, ${[v.region, v.pais].filter(Boolean).join(", ")}. ${v.nota}`,
        ...(v.slug ? { url: `${SITE_URL}/vinos/${v.slug}` } : {}),
      })),
    },
    migas([["Inicio", "/"], ["Blog", "/blog"], [TITULO_TOP100, RUTA_TOP100]]),
  );

const dos = (n: number) => String(n).padStart(2, "0");

function Nota({ rotulo, valor, de }: { rotulo: string; valor: number | null; de: number }) {
  if (valor === null) return null;
  return (
    <div className={styles.nota}>
      <dt>{rotulo}</dt>
      <dd>
        <span className={styles.barra} aria-hidden="true">
          <i style={{ width: `${(valor / de) * 100}%` }} />
        </span>
        {valor}/{de}
      </dd>
    </div>
  );
}

/** Página de la revista por vino del Top 10: fondos alternados, número gigante y puntaje en círculo. */
function Cima({ v }: { v: VinoTop }) {
  const tono = v.lugar === 1 ? styles.vino : v.lugar % 2 === 0 ? styles.claro : styles.oscuro;
  return (
    <li className={`${styles.cima} ${tono}`}>
      <span className={styles.fantasma} aria-hidden="true">
        {dos(v.lugar)}
      </span>
      <div className={styles.cimaAlto}>
        <p className={styles.numero}>
          <small>N.º</small>
          {dos(v.lugar)}
        </p>
        <p className={styles.circulo}>
          <b>{v.puntaje}</b>
          <small>/100</small>
        </p>
      </div>
      <div className={styles.cimaCuerpo}>
        <p className={styles.mono}>
          {TIPO_LABEL[v.tipo]} · <Bandera pais={v.pais} /> {v.pais}
        </p>
        <h3>{v.nombre}</h3>
        <p className={styles.productor}>{[v.productor, v.anada].filter(Boolean).join(" · ")}</p>
        <p className={styles.mono}>{v.region}</p>
      </div>
      <div className={styles.cimaNotas}>
        <dl>
          <Nota rotulo="Calidad" valor={v.calidad} de={50} />
          <Nota rotulo="Precio-placer" valor={v.precioPlacer} de={30} />
          <Nota rotulo="Recompra" valor={v.recompra} de={20} />
        </dl>
        <p className={styles.cata}>{v.nota}</p>
        <p className={styles.vaCon}>
          <span className={styles.mono}>Va con</span>
          {v.vaCon}
        </p>
      </div>
    </li>
  );
}

export default async function Page() {
  if (!storeEnabled()) notFound();
  const { wines } = await getCatalog();
  const slugs = new Set(TOP100.map((v) => v.slug));
  const tienda: Record<string, EnTienda> = Object.fromEntries(
    wines
      .filter((w) => slugs.has(w.slug))
      .map((w) => [w.slug, { nombre: w.name, precio: w.priceCents, antes: w.compareAtCents ?? null, disponible: w.available, stock: w.stock ?? null, foto: w.imageUrl }]),
  );
  const [primero, ...resto] = TOP100.slice(0, 10);

  return (
    <article id="top100" className={styles.articulo}>
      <JsonLd data={datos()} />
      <Medir id="top100" />

      <header className={styles.hero}>
        <picture>
          <source type="image/avif" srcSet="/img/top100/rafa-480.avif 480w, /img/top100/rafa-900.avif 900w" sizes="(min-width: 900px) 46vw, 100vw" />
          <img src="/img/top100/rafa-900.webp" srcSet="/img/top100/rafa-480.webp 480w, /img/top100/rafa-900.webp 900w" sizes="(min-width: 900px) 46vw, 100vw" width={900} height={1600} alt="Ilustración de Rafa Aguirre con lentes oscuros, probando una copa de vino blanco en una terraza" fetchPriority="high" className={styles.heroImg} />
        </picture>
        <div className={styles.heroTexto}>
          <p className={styles.mono}>
            <Link href="/blog">Blog</Link> · Guía · Edición 2026
          </p>
          <h1>
            <span>Los </span>
            <b>100</b>
            <span> de Rafa 2026</span>
          </h1>
          <p className={styles.bajada}>Lo mejor que probé en 2026 y lo que voy a recomendar en 2027.</p>
          <div className={styles.acciones}>
            <DescargaRevista ubicacion="arriba" tone="dark" />
            <ButtonLink href="#lista" variant="secondary" tone="dark" size="lg">
              Ver los 100
            </ButtonLink>
          </div>
          <p className={styles.firma}>
            Por {AUTHOR.name} · <time dateTime={FECHA_TOP100}>{formatDate(FECHA_TOP100)}</time>
          </p>
        </div>
      </header>

      <section className={`${styles.seccion} ${styles.carta}`} aria-labelledby="carta">
        <h2 id="carta">Cien vinos que vale la pena destapar.</h2>
        <div>
          <p>Esta es mi lista de 2026. La ordené por calidad, pero a cada vino también le puse nota por el placer que da por lo que cuesta y por las ganas de volver a comprarlo.</p>
          <p>Hay añadas legendarias para una ocasión grande y hay botellas para un martes cualquiera. Todas me dijeron algo.</p>
          <p>Diecinueve las puedes pedir hoy mismo en Viviendo Vino, desde una botella. Guárdala, compártela y dime cuál probaste.</p>
          <p className={styles.rubrica}>
            <b>Rafa Aguirre</b>
            <span className={styles.mono}>Fundador de Viviendo Vino</span>
          </p>
        </div>
      </section>

      <section className={styles.quien} aria-labelledby="quien">
        <picture>
          <source type="image/avif" srcSet="/img/top100/copa-640.avif 640w, /img/top100/copa-1080.avif 1080w" sizes="(min-width: 900px) 50vw, 100vw" />
          <img src="/img/top100/copa-1080.webp" srcSet="/img/top100/copa-640.webp 640w, /img/top100/copa-1080.webp 1080w" sizes="(min-width: 900px) 50vw, 100vw" width={1080} height={680} alt="" loading="lazy" decoding="async" />
        </picture>
        <div>
          <p className={styles.mono}>Detrás de cada copa</p>
          <h2 id="quien">Rafa Aguirre</h2>
          <p>Rafael Aguirre Palencia lleva más de 20 años en el mundo del vino como enófilo, comunicador y explorador de la cultura vinícola. Ha recorrido regiones productoras de México, Estados Unidos, Francia, España, Alemania y Portugal, y ha participado en incontables catas y maridajes.</p>
          <p>
            Ha diseñado cartas de vinos para restaurantes y colabora con bodegas, restaurantes y tiendas. Desde @viviendovino recomienda vino de forma cercana y sin complicaciones. <Link href="/nosotros">Conoce su historia</Link>
          </p>
          <ul className={styles.hechos}>
            {RAFA_FACTS.map((h) => (
              <li key={h.label}>
                <b>{h.value}</b> {h.label}
              </li>
            ))}
          </ul>
          <p className={styles.cita}>“{RAFA_QUOTE}”</p>
        </div>
      </section>

      <section className={`${styles.seccion} ${styles.leer}`} aria-label="Cómo leer la lista">
        <div>
          <h2>Un número manda. Tres lo explican.</h2>
          <p>
            El <b>puntaje</b> es sobre 100 y ordena la lista. Detrás hay tres notas de Rafa: <b>calidad</b> (sobre 50), <b>precio-placer</b>, o cuánto disfrutas por lo que pagas (sobre 30), y <b>recompra</b>, o las ganas de volver a comprarlo (sobre 20).
          </p>
          <p>70 tintos, 20 blancos, 8 espumosos y 2 rosados. La añada más vieja es de 1997: el N.º 1.</p>
        </div>
        <div>
          <h2>8 países en una sola copa.</h2>
          <ul className={styles.paises}>
            {PAISES.map((p) => (
              <li key={p.pais}>
                <span>
                  <Bandera pais={p.pais} /> {p.pais}
                </span>
                <i aria-hidden="true">
                  <i style={{ width: `${(p.vinos / PAISES[0].vinos) * 100}%` }} />
                </i>
                <b>{p.vinos}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="cima" className={styles.top10}>
        <div className={styles.seccion}>
          <h2 id="cima">La cima: del 1 al 10</h2>
        </div>
        <ol>
          <Cima v={primero} />
          {resto.map((v) => (
            <Cima key={v.lugar} v={v} />
          ))}
        </ol>
      </section>

      <section className={styles.mitad} aria-labelledby="mitad">
        <div>
          <h2 id="mitad">Llévate los cien en el celular.</h2>
          <p>La revista completa en PDF, con las notas de cata y con qué va cada vino.</p>
          <DescargaRevista ubicacion="mitad" tone="dark" />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- portada ya optimizada */}
        <img src="/img/top100/portada-640.webp" alt="Portada de la revista digital Los 100 de Rafa 2026" width={640} height={1138} loading="lazy" decoding="async" />
      </section>

      <section id="lista" className={`${styles.seccion} ${styles.ancha}`} aria-labelledby="lista-titulo">
        <h2 id="lista-titulo">La lista completa</h2>
        <ul className={styles.capitulos}>
          {CAPITULOS.map((c) => (
            <li key={c.rango}>
              <span className={styles.rango}>{c.rango}</span>
              <h3>{c.titulo}</h3>
              <p>{c.texto}</p>
              <p className={styles.mono}>{c.datos}</p>
            </li>
          ))}
        </ul>
        <Lista tienda={tienda} />
      </section>

      <section className={styles.seis} aria-labelledby="seis">
        <div className={styles.seccion}>
          <p className={styles.mono}>Seis de seis</p>
          <h2 id="seis">Los que más dan por lo que cuestan están en Viviendo Vino.</h2>
          <p className={styles.entrada}>Solo seis vinos de los cien sacaron 26 de 30 en precio-placer, la nota más alta. Los seis se piden aquí.</p>
          <ul className={styles.botellas}>
            {SEIS.map((v) => {
              const t = tienda[v.slug!];
              return (
                <li key={v.lugar} className={t && !t.disponible ? styles.agotada : undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto del catálogo, ya optimizada */}
                  {t?.foto && <img src={t.foto} alt="" width={880} height={1184} loading="lazy" decoding="async" />}
                  <p className={styles.mono}>
                    N.º {v.lugar} · {v.precioPlacer}/30
                  </p>
                  <h3>{t ? <Link href={`/vinos/${v.slug}`}>{v.nombre}</Link> : v.nombre}</h3>
                  <p>{v.nota}</p>
                  {t && (
                    <div className={styles.compra}>
                      <Price cents={t.precio} compareCents={t.antes} size="sm" />
                      {t.disponible ? <AgregarVino slug={v.slug!} nombre={t.nombre} stock={t.stock} /> : <span>Agotado por ahora</span>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className={styles.cierre} aria-labelledby="cierre">
        <div>
          <h2 id="cierre">Cien vinos. Diecinueve, a un clic.</h2>
          <p>¿Cuál abres primero? Pasa esta guía por WhatsApp a quien le guste el vino. Y si una botella te llamó, pídela aquí, desde una.</p>
          <div className={styles.acciones}>
            <ButtonLink href="/vinos" tone="dark" size="lg">
              Ver todos los vinos
            </ButtonLink>
            <DescargaRevista ubicacion="final" tone="dark" variant="secondary" />
          </div>
          <p className={styles.legal}>Disfruta con moderación. Contenido solo para mayores de edad. Puntajes, notas y maridajes: Rafa Aguirre, 2026.</p>
        </div>
      </section>
    </article>
  );
}
