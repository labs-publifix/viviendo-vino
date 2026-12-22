import type { Metadata } from "next";
import { WineScanLink } from "@/app/_ui/WineScanLink";
import { seo } from "@/lib/seo";
import { JsonLd } from "@/app/_ui/JsonLd";
import { grafo, migas } from "@/lib/jsonld";
import { SITE_URL } from "@/lib/site";
import { notFound } from "next/navigation";
import { etiquetaKits, KitsPrearmados } from "@/app/_ui/KitsPrearmados";
import { getEnvioPublico } from "@/lib/envio/repo";
import { Icon } from "@/app/_ui/Icon";
import { Heading, NumberedLabel } from "@/app/_ui/Typography";
import { etiquetaSeleccion } from "@/lib/seleccion";
import { CatalogoVinos } from "./CatalogoVinos";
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
          Cada vino pasó por el criterio de Rafa: calidad, autenticidad, origen y personalidad. Compra desde 1 botella;
          envío gratis desde {formatMXN(envio.umbralCentavos)} por selección.
        </p>
        <WineScanLink>¿No sabes cuál elegir? Escanea un vino que te gustó y te sugerimos uno parecido</WineScanLink>
      </header>

      <CatalogoVinos
        wines={wines}
        categories={categories.map((c) => ({ slug: c.slug, name: c.name, intro: c.intro }))}
        selections={selections.map((g) => ({ id: g.id, name: g.name }))}
      />

      <section id="selecciones" className={styles.category} aria-labelledby="selecciones-title">
        <div className={styles.categoryHead}>
          <NumberedLabel>Selecciones</NumberedLabel>
          <h2 id="selecciones-title" className={styles.categoryTitle}>
            Nuestras selecciones.
          </h2>
          <p className={styles.categoryIntro}>
            Cada selección reúne los vinos de una bodega aliada, elegidos por Rafa. Mézclalas como quieras: cada una
            llega en su propio envío, gratis desde {formatMXN(envio.umbralCentavos)}.
          </p>
        </div>
        <ul className={styles.selecciones}>
          {selections.map((g) => (
            <li key={g.id} className={styles.seleccion}>
              <h3>{etiquetaSeleccion(g.name)}</h3>
              {g.description && <p>{g.description}</p>}
              <a href={`/vinos?seleccion=${g.id}#vinos`} className={styles.seleccionLink}>
                Ver sus {g.wineCount} {g.wineCount === 1 ? "vino" : "vinos"} <Icon name="arrow" size={16} />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {kits.length > 0 && (
        <section id="kits" className={styles.category} aria-labelledby="kits-title">
          <div className={styles.categoryHead}>
            <NumberedLabel>{etiquetaKits(kits, envio.umbralCentavos)}</NumberedLabel>
            <h2 id="kits-title" className={styles.categoryTitle}>
              ¿Prefieres que Rafa elija?
            </h2>
            <p className={styles.categoryIntro}>Botellas de una misma selección, combinadas por Rafa. Se agregan juntas y puedes sumar más vinos.</p>
          </div>
          <div className={styles.kits}>
            <KitsPrearmados kits={kits} selections={selections} wines={wines} envio={envio} />
          </div>
        </section>
      )}
    </div>
  );
}
