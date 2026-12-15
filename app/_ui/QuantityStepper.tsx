import { Icon } from "./Icon";
import styles from "./QuantityStepper.module.css";

// Control de cantidad por vino (Fundamentos C-05). Botones de 44 px.
export function QuantityStepper({
  value,
  label,
  onIncrement,
  onDecrement,
  canIncrement,
  min = 0,
  contexto = "en tu carrito",
}: {
  value: number;
  label: string;
  onIncrement?: () => void;
  onDecrement?: () => void;
  canIncrement: boolean;
  /** Valor más bajo permitido (1 en la ficha: se elige cuántas agregar). */
  min?: number;
  /** "en tu carrito", "para agregar"… completa la etiqueta para lectores de pantalla. */
  contexto?: string;
}) {
  return (
    <div className={styles.stepper} role="group" aria-label={`Cantidad de ${label} ${contexto}`}>
      <button type="button" className={styles.btn} onClick={onDecrement} disabled={value <= min} aria-label={`Una ${label} menos`}>
        <Icon name="minus" size={18} />
      </button>
      <output className={styles.value} aria-live="polite">
        {value}
      </output>
      <button type="button" className={styles.btn} onClick={onIncrement} disabled={!canIncrement} aria-label={`Una ${label} más`}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
