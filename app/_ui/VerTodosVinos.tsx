import { ButtonLink } from "./Button";
import { Icon } from "./Icon";
import styles from "./VerTodosVinos.module.css";

// "Ver todos los vinos" al terminar una sección, para que siempre haya un paso siguiente hacia el catálogo.
export function VerTodosVinos({ pregunta }: { pregunta?: string }) {
  return (
    <div className={styles.caja}>
      {pregunta && <p className={styles.pregunta}>{pregunta}</p>}
      <ButtonLink href="/vinos" variant="secondary" size="lg" className={styles.boton}>
        Ver todos los vinos <Icon name="arrow" size={18} />
      </ButtonLink>
    </div>
  );
}
