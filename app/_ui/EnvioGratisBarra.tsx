import { progresoEnvioGratis } from "@/lib/envio/rules";
import { formatMXNCuenta } from "@/lib/money";
import styles from "./EnvioGratisBarra.module.css";

// Barra hacia el envío gratis de una selección (carrito y checkout). Muestra la cuenta completa, al centavo: lo que
// lleva en vinos de esa selección y lo que le falta, para que cuadre con la suma de sus botellas aunque el carrito
// tenga otras selecciones. El subtotal y el umbral deben venir del servidor (los mismos con los que se cobra).
export function EnvioGratisBarra({ subtotalCentavos, umbralCentavos }: { subtotalCentavos: number; umbralCentavos: number }) {
  const p = progresoEnvioGratis(subtotalCentavos, umbralCentavos);
  return (
    <div className={styles.barra}>
      <p className={styles.texto} aria-live="polite">
        {p.gratis ? (
          <>
            <strong>Esta selección ya tiene envío gratis.</strong> Llevas {formatMXNCuenta(subtotalCentavos)} en sus vinos.
          </>
        ) : (
          <>
            Llevas {formatMXNCuenta(subtotalCentavos)} en vinos de esta selección. Te faltan <strong>{formatMXNCuenta(p.faltaCentavos)}</strong> para
            su envío gratis (desde {formatMXNCuenta(umbralCentavos)}).
          </>
        )}
      </p>
      <div
        className={styles.pista}
        role="progressbar"
        aria-label="Avance hacia el envío gratis de esta selección"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(p.avance * 100)}
      >
        <span className={`${styles.relleno} ${p.gratis ? styles.listo : ""}`} style={{ width: `${p.avance * 100}%` }} />
      </div>
    </div>
  );
}
