import Link from "next/link";
import { Icon } from "./Icon";
import styles from "./SeguirComprando.module.css";

// Volver a la tienda desde el carrito o el checkout sin perder nada: el carrito se guarda en el navegador
// (16 dic 2026). En el checkout también ofrece regresar al carrito para cambiar cantidades.
export function SeguirComprando({ alCarrito = false }: { alCarrito?: boolean }) {
  return (
    <nav className={styles.nav} aria-label="Seguir comprando">
      <Link href="/vinos" className={styles.link}>
        <span className={styles.flecha} aria-hidden="true">
          <Icon name="arrow" size={16} />
        </span>
        Seguir comprando
      </Link>
      {alCarrito && (
        <Link href="/carrito" className={styles.link}>
          Editar carrito
        </Link>
      )}
      <span className={styles.nota}>Tu carrito se queda guardado.</span>
    </nav>
  );
}
