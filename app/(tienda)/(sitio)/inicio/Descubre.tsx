import { ArticleCard } from "@/app/_ui/ArticleCard";
import { ButtonLink } from "@/app/_ui/Button";
import { DarkBlock } from "@/app/_ui/DarkBlock";
import { Icon } from "@/app/_ui/Icon";
import { Heading, NumberedLabel } from "@/app/_ui/Typography";
import { RAFA_PHOTO } from "@/lib/about";
import { EspecialTop100 } from "@/app/_ui/EspecialTop100";
import { getArticles, toSummary } from "@/lib/blog/content";
import { SOCIAL } from "@/lib/social";
import { QuizFoto } from "../quiz/QuizFoto";
import styles from "./descubre.module.css";

// Secciones de la portada que llevan a Wine Scan, Quiz IA, Nosotros, Blog e Instagram (oct 2026; Wine Scan va
// primero desde el 2 nov).
// 05 y 06 siguen el patrón de 01 a 04 (etiqueta numerada, título, texto, botón); Nosotros y Blog son
// editoriales, sin número. Solo estructura y contenido: el quiz, el escáner y el blog llegan después.

const INSTAGRAM = SOCIAL.find((s) => s.id === "instagram")!;

/** `conQuiz`: el bloque 06 del Quiz IA; no se muestra cuando la portada ya abre con él. */
export async function Descubre({ conQuiz }: { conQuiz: boolean }) {
  const recientes = (await getArticles()).slice(0, 3).map(toSummary);
  return (
    <>
      {/* 05 Wine Scan en bloque oscuro, primero: es la función que más queremos destacar (2 nov 2026). Alterna
          claro y oscuro a mitad de la portada (Manual §6, bloques puntuales). */}
      <div className={styles.darkGap}>
        <DarkBlock aria-labelledby="scan-title">
          <div className={`${styles.teaser} ${styles.reverse} ${styles.onDark}`}>
            <div className={styles.copy}>
              <NumberedLabel n={5} tone="dark">
                Wine Scan
              </NumberedLabel>
              <Heading id="scan-title">Toma una foto de la etiqueta y descubre tu vino</Heading>
              <p className={styles.lede}>
                Obtén al instante la ficha técnica y la guía de maridaje de cualquier vino. Solo escanea la etiqueta o sube una foto de ella y sabrás cómo servirlo y qué comer con él.
              </p>
              <p className={styles.detail}>
                <Icon name="camera" size={16} /> Desde tu celular.
              </p>
              <div className={styles.actions}>
                <ButtonLink href="/wine-scan" tone="dark">
                  Escanear una etiqueta
                </ButtonLink>
              </div>
            </div>

            {/* Ilustración del escáner: una botella real dentro del visor de la cámara. Decorativa. */}
            <div className={styles.visual} aria-hidden="true">
              <div className={styles.scanFrame}>
                {/* eslint-disable-next-line @next/next/no-img-element -- foto ya optimizada */}
                <img src="/img/vinos/valpolicella-ripasso-classico-superiore-doc-2020.webp" alt="" width={880} height={1184} loading="lazy" decoding="async" />
                <span className={styles.scanCorners} />
                <span className={styles.scanLine} />
              </div>
            </div>
          </div>
        </DarkBlock>
      </div>

      {conQuiz && (
        <section className={`${styles.section} ${styles.teaser}`} aria-labelledby="quiz-title">
          <div className={styles.copy}>
            <NumberedLabel n={6}>Quiz IA</NumberedLabel>
            <Heading id="quiz-title">¿No sabes cuál elegir? Te ayudamos.</Heading>
            <p className={styles.lede}>Dinos qué plan tienes y qué habrá en la mesa. Te decimos qué botella llevar, desde 1.</p>
            <p className={styles.detail}>
              <Icon name="clock" size={16} /> Son cinco toques.
            </p>
            <div className={styles.actions}>
              <ButtonLink href="/quiz">Hacer el quiz</ButtonLink>
            </div>
          </div>

          {/* Foto real de personas haciendo el quiz (9 dic 2026): antes era una ilustración que parecía parte de la interfaz. */}
          <div className={styles.visual}>
            <QuizFoto sizes="(min-width: 1200px) 560px, (min-width: 900px) 46vw, 100vw" className={styles.quizPhoto} />
          </div>
        </section>
      )}

      <section className={`${styles.section} ${styles.about}`} aria-labelledby="nosotros-title">
        {/* eslint-disable-next-line @next/next/no-img-element -- foto optimizada */}
        <img src={RAFA_PHOTO.src} alt="Rafa Aguirre, fundador de Viviendo Vino" width={RAFA_PHOTO.width} height={RAFA_PHOTO.height} loading="lazy" className={styles.aboutPhoto} />
        <div className={styles.copy}>
          <NumberedLabel>Nosotros</NumberedLabel>
          <Heading id="nosotros-title">Conoce a quien elige cada vino.</Heading>
          <p className={styles.lede}>
            Rafa Aguirre es el fundador de Viviendo Vino. Conoce quién es y cómo elegimos cada botella.
          </p>
          <div className={styles.actions}>
            <ButtonLink href="/nosotros" variant="secondary">
              Conocer a Rafa
            </ButtonLink>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="blog-title">
        <div className={styles.blogHead}>
          <div className={styles.copy}>
            <NumberedLabel>Blog y guías</NumberedLabel>
            <Heading id="blog-title">Aprende de vino sin complicarte.</Heading>
            <p className={styles.lede}>Artículos y guías de maridaje en PDF, explicados en palabras sencillas.</p>
          </div>
          <div className={styles.actions}>
            <ButtonLink href="/blog">Leer el blog</ButtonLink>
            <ButtonLink href="/blog#guias" variant="secondary">
              Ver guías en PDF
            </ButtonLink>
          </div>
        </div>

        <div className={styles.especial}>
          <EspecialTop100 />
        </div>

        {/* Los 3 artículos más recientes del blog (content/blog/), con la misma tarjeta de color. */}
        {recientes.length > 0 && (
          <ul className={styles.articles}>
            {recientes.map((a) => (
              <li key={a.slug}>
                <ArticleCard article={a} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Comunidad: invitación a seguir @viviendovino (sin feed desde el 9 dic 2026). Lleva el espacio final antes
          del bloque oscuro del cierre. */}
      <section className={`${styles.section} ${styles.instagram}`} aria-labelledby="instagram-title">
        <div className={styles.blogHead}>
          <div className={styles.copy}>
            <NumberedLabel>Comunidad</NumberedLabel>
            <Heading id="instagram-title">Somos casi 30 mil en Instagram</Heading>
            <p className={styles.lede}>
              El vino se disfruta más cuando se comparte. Síguenos, descubre nuevas etiquetas y cuéntanos qué estás tomando. ¡Brindemos juntos!
            </p>
          </div>
          <div className={styles.actions}>
            <ButtonLink href={INSTAGRAM.href} target="_blank" rel="noopener noreferrer" variant="secondary">
              <Icon name="instagram" size={18} /> Ir a @viviendovino
              <span className="vv-sr-only"> (se abre en otra pestaña)</span>
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
