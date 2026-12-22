import Link from "next/link";
import { AgregarVarias } from "@/app/_ui/AgregarVino";
import { ButtonLink } from "@/app/_ui/Button";
import { Icon } from "@/app/_ui/Icon";
import { Notice } from "@/app/_ui/Notice";
import { Price } from "@/app/_ui/Price";
import { Savings } from "@/app/_ui/Savings";
import { Heading, MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { TEXTOS } from "@/lib/quiz/config";
import type { QuizResult, ResultKit } from "@/lib/quiz/result";
import { formatMXN } from "@/lib/money";
import styles from "./quiz.module.css";

// Resultado de la versión anterior del quiz (caja de 6), solo para los enlaces que ya se compartieron o se mandaron por
// correo. El quiz de hoy usa Resultado.tsx.

export function ResultAnterior({ result }: { result: QuizResult }) {
  const { kit } = result;
  return (
    <div className={styles.result}>
      <header className={styles.profile}>
        <NumberedLabel>Perfil de vino</NumberedLabel>
        <h1 className={styles.profileName}>{result.perfil.nombre}</h1>
        <p className={styles.profileText}>{result.perfil.fraseCorta}</p>
      </header>

      {kit && (
        <section className={styles.kit} aria-labelledby="kit-title">
          <div className={styles.kitHead}>
            <Heading level={2} size="subtitle" id="kit-title">
              Su caja de 6
            </Heading>
            <div className={styles.kitMeta}>
              {kit.grupoNombre && <MonoTag>{kit.grupoNombre}</MonoTag>}
              <Price cents={kit.totalCentavos} size="md" />
              <Savings cents={kit.ahorroCentavos} />
            </div>
          </div>
          <KitLines kit={kit} />
          {!kit.disponible && <Notice kind="aviso">Una de estas botellas se agotó. Agrega las demás desde su ficha o elige otra en el catálogo.</Notice>}
        </section>
      )}

      <div className={styles.actions}>
        {kit?.disponible && (
          <AgregarVarias items={kit.lineas.map((l) => ({ slug: l.slug, quantity: l.cantidad }))} nombre="Caja del quiz" origen="quiz" size="lg" block>
            <Icon name="cart" size={20} /> Agregar las 6 al carrito
          </AgregarVarias>
        )}
        <ButtonLink href="/quiz?origen=compartido" variant={kit?.disponible ? "secondary" : "primary"} size="lg" block>
          Descubre qué vino va con tu plan
        </ButtonLink>
        <ButtonLink href="/vinos" variant="secondary" size="lg" block>
          Ver todos los vinos
        </ButtonLink>
      </div>

      <p className={styles.legal}>Disfruta con moderación. Venta y consumo solo para mayores de 18 años.</p>
    </div>
  );
}

function KitLines({ kit }: { kit: ResultKit }) {
  return (
    <ul className={styles.lines}>
      {kit.lineas.map((l) => (
        <li key={l.slug} className={styles.line}>
          <div className={styles.photo}>
            {l.imagen ? (
              // eslint-disable-next-line @next/next/no-img-element -- fotos ya optimizadas del catálogo
              <img src={l.imagen} alt={`Botella de ${l.nombre}`} width={880} height={1184} loading="lazy" decoding="async" />
            ) : (
              <Icon name="glass" size={28} />
            )}
          </div>
          <div className={styles.lineBody}>
            <p className={`${styles.role} ${styles[l.rol]}`}>{TEXTOS.roles[l.rol]}</p>
            <h3 className={styles.lineName}>
              <Link href={`/vinos/${l.slug}`}>{l.nombre}</Link>
            </h3>
            <p className={styles.lineQty}>
              {l.cantidad} × {formatMXN(l.precioCentavos)}
              {!l.disponible && <span className={styles.soldOut}> · Agotado por ahora</span>}
            </p>
            {l.motivo && <p className={styles.reason}>{l.motivo}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
