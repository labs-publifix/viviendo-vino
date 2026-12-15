import { avanceEnvioGratis } from "@/lib/envio/rules";
import { formatMXN } from "@/lib/money";
import styles from "./EnvioGratisBarra.module.css";

// Barra hacia el envío gratis de una selección (carrito y checkout). Con el umbral alcanzado, lo confirma.
export function EnvioGratisBarra({ subtotalCentavos, umbralCentavos }: { subtotalCentavos: number; umbralCentavos: number }) {
  const avance = avanceEnvioGratis(subtotalCentavos, { umbralCentavos, apoyoBps: 0, maxBotellas: 0 });
  const falta = umbralCentavos - subtotalCentavos;
  return (
    <div className={styles.barra}>
      <p className={styles.texto}>
        {falta <= 0 ? (
          <strong>Esta selección ya tiene envío gratis.</strong>
        ) : (
          <>
            Te faltan <strong>{formatMXN(falta)}</strong> para el envío gratis de esta selección.
          </>
        )}
      </p>
      <div
        className={styles.pista}
        role="progressbar"
        aria-label="Avance hacia el envío gratis"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(avance * 100)}
      >
        <span className={`${styles.relleno} ${falta <= 0 ? styles.listo : ""}`} style={{ width: `${avance * 100}%` }} />
      </div>
    </div>
  );
}
