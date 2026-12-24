import Link from "next/link";
import { RUTA_TOP100 } from "@/lib/top100/meta";
import { Icon } from "./Icon";
import styles from "./EspecialTop100.module.css";

/** Enlace destacado al artículo especial "Los 100 de Rafa 2026" (blog y portada). */
export function EspecialTop100({ nivel = 3 }: { nivel?: 2 | 3 }) {
  const T = `h${nivel}` as const;
  return (
    <Link href={RUTA_TOP100} className={styles.especial}>
      <picture>
        <source type="image/avif" srcSet="/img/top100/copa-640.avif 640w, /img/top100/copa-1080.avif 1080w" sizes="(min-width: 760px) 50vw, 100vw" />
        <img src="/img/top100/copa-1080.webp" alt="" width={1080} height={680} loading="lazy" decoding="async" />
      </picture>
      <div className={styles.texto}>
        <p className={styles.etiqueta}>Especial · Edición 2026</p>
        <T>
          Los <b>100</b> de Rafa 2026
        </T>
        <p>Los cien vinos que Rafa probó este año y recomienda para 2027, con sus puntajes y notas de cata.</p>
        <span className={styles.ver}>
          Ver la lista <Icon name="arrow" size={16} />
        </span>
      </div>
    </Link>
  );
}
