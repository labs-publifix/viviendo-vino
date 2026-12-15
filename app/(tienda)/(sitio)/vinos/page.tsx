import type { Metadata } from "next";
import { WineScanLink } from "@/app/_ui/WineScanLink";
import { seo } from "@/lib/seo";
import { JsonLd } from "@/app/_ui/JsonLd";
import { grafo, migas } from "@/lib/jsonld";
import { SITE_URL } from "@/lib/site";
import { notFound } from "next/navigation";
import { KitsPrearmados } from "@/app/_ui/KitsPrearmados";
import { getEnvioPublico } from "@/lib/envio/repo";
import { WineCard } from "@/app/_ui/WineCard";
import { Heading, MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getCatalog } from "@/lib/catalog/repo";
import { formatMXN } from "@/lib/money";
import styles from "./vinos.module.css";

export const metadata: Metadata = seo({
  titulo: "Vinos de distintas regiones: blancos, tintos y espumosos · Viviendo Vino",
  descripcion: "Blancos, rosados, tintos y espumosos de distintas regiones. Compra desde 1 botella, con envío a todo México y envío gratis desde $2,000 por selección.",
  ruta: "/vinos",
});

export default async function Vinos() {
  if (!storeEnabled()) notFound();
  const { wines, categories, kits, selections } = await getCatalog();
  const envio = await getEnvioPublico(selections.map((g) => g.id));

  const listado = {
    "@type": "CollectionPage",
    name: "Vinos de Viviendo Vino",
    url: `${SITE_URL}/vinos`,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: wines.map((w, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/vinos/${w.slug}`, name: w.name })),
    },
  };

  return (
    <div className={styles.page}>
      <JsonLd data={grafo(listado, migas([["Inicio", "/"], ["Vinos", "/vinos"]]))} />
      <header className={styles.intro}>
        <NumberedLabel>Catálogo</NumberedLabel>
        <Heading level={1} size="section">
          Vinos.
        </Heading>
        <p className={styles.lede}>
          Cada vino de esta tienda pasó por el criterio de Rafa: calidad, autenticidad, origen y personalidad. Compra
          desde 1 botella y mezcla selecciones; cada una llega en su propio envío, gratis desde{" "}
          {formatMXN(envio.umbralCentavos)}.
        </p>
        <WineScanLink>¿No sabes cuál elegir? Escanea un vino que te gustó y te sugerimos uno parecido</WineScanLink>
        <nav aria-label="Categorías" className={styles.jump}>
          <ul>
            {kits.length > 0 && (
              <li>
                <a href="#kits">
                  Kits de 6 <span>{kits.length}</span>
                </a>
              </li>
            )}
            {categories.map((c) => (
              <li key={c.slug}>
                <a href={`#${c.slug}`}>
                  {c.name} <span>{c.wineCount}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {kits.length > 0 && (
        <section id="kits" className={styles.category} aria-labelledby="kits-title">
          <div className={styles.categoryHead}>
            <NumberedLabel>Kits de 6</NumberedLabel>
            <h2 id="kits-title" className={styles.categoryTitle}>
              Kits de 6.
            </h2>
            <p className={styles.categoryIntro}>Seis botellas de una selección, elegidas para ti. Se agregan juntas y puedes sumar más vinos.</p>
          </div>
          <div className={styles.kits}>
            <KitsPrearmados kits={kits} selections={selections} wines={wines} envio={envio} />
          </div>
        </section>
      )}

      {categories.map((c, i) => {
        const list = wines.filter((w) => w.category === c.slug);
        if (list.length === 0) return null;
        return (
          <section key={c.slug} id={c.slug} className={styles.category} aria-labelledby={`${c.slug}-title`}>
            <div className={styles.categoryHead}>
              <NumberedLabel n={i + 1}>{c.name}</NumberedLabel>
              <h2 id={`${c.slug}-title`} className={styles.categoryTitle}>
                {c.name}.
              </h2>
              <p className={styles.categoryIntro}>{c.intro}</p>
              <MonoTag>
                {list.length} {list.length === 1 ? "vino" : "vinos"} · desde {formatMXN(c.minPriceCents)} por botella
              </MonoTag>
            </div>
            <ul className={styles.grid}>
              {list.map((w) => (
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
        );
      })}
    </div>
  );
}
