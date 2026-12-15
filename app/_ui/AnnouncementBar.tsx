import Link from "next/link";
import { Icon } from "./Icon";
import styles from "./AnnouncementBar.module.css";

// Franja de anuncio (reestructura del 16 dic 2026): un solo mensaje fijo, sin movimiento ni controles, para no
// competir con la compra. Es el primero que está encendido en /admin/anuncios (los demás quedan guardados para
// rotarlos cuando se quiera). Con enlace, el mensaje se vuelve liga (las externas abren en otra pestaña).
export type AnnouncementItem = { texto: string; enlace: string | null };

export function AnnouncementBar({ items }: { items: AnnouncementItem[] }) {
  const item = items[0];
  if (!item) return null;
  return (
    <div className={styles.bar} role="region" aria-label="Anuncio">
      <p className={styles.mensaje}>
        {!item.enlace ? (
          item.texto
        ) : item.enlace.startsWith("/") ? (
          <Link href={item.enlace}>
            {item.texto} <Icon name="arrow" size={14} />
          </Link>
        ) : (
          <a href={item.enlace} target="_blank" rel="noopener noreferrer">
            {item.texto} <Icon name="arrow" size={14} />
          </a>
        )}
      </p>
    </div>
  );
}
