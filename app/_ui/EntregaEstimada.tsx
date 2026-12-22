"use client";

import { ENTREGA_MAX, ENTREGA_MIN, textoEntrega } from "@/lib/envio/entrega";
import { useHydrated } from "@/lib/use-hydrated";
import { Icon } from "./Icon";
import styles from "./EntregaEstimada.module.css";

const PLAZO = `${ENTREGA_MIN} a ${ENTREGA_MAX} días hábiles`;

/** "Llega entre el 28 de diciembre y el 4 de enero". La fecha se calcula en el navegador (la página se guarda en caché). */
export function EntregaEstimada({ compacta = false }: { compacta?: boolean }) {
  const hydrated = useHydrated();
  const titulo = hydrated ? `Llega ${textoEntrega(new Date())}` : `Llega en ${PLAZO}`;
  if (compacta) return <>{titulo}.</>;
  return (
    <p className={styles.entrega}>
      <Icon name="truck" size={20} />
      <span>
        <strong>{titulo}</strong>
        <small>Si compras hoy: de {PLAZO}, a todo México.</small>
      </span>
    </p>
  );
}
