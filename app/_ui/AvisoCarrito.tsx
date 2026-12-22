"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { EVENTO_AGREGADO, type DetalleAgregado } from "@/lib/cart/store";
import { EntregaEstimada } from "./EntregaEstimada";
import { Icon } from "./Icon";
import styles from "./AvisoCarrito.module.css";

// Aviso breve al agregar botellas: qué se agregó, cuántas lleva el carrito y un enlace al carrito. Se va solo a los
// 5 segundos (o al cerrarlo); no roba el foco. En el carrito no aparece.
export function AvisoCarrito() {
  const ruta = usePathname();
  const [aviso, setAviso] = useState<(DetalleAgregado & { n: number }) | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    const on = (e: Event) => {
      const d = (e as CustomEvent<DetalleAgregado>).detail;
      setAviso((prev) => ({ ...d, n: (prev?.n ?? 0) + 1 }));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAviso(null), 5000);
    };
    window.addEventListener(EVENTO_AGREGADO, on);
    return () => {
      window.removeEventListener(EVENTO_AGREGADO, on);
      window.clearTimeout(timer);
    };
  }, []);

  if (!aviso || ruta === "/carrito" || ruta === "/checkout") return null;
  const que = aviso.cantidad === 1 ? aviso.nombre : `${aviso.cantidad} botellas · ${aviso.nombre}`;
  return (
    <div className={styles.aviso} role="status" key={aviso.n}>
      <span className={styles.icono} aria-hidden="true">
        <Icon name="check" size={18} />
      </span>
      <p className={styles.texto}>
        <strong>Agregaste {que}.</strong>
        <span>
          Llevas {aviso.botellas} {aviso.botellas === 1 ? "botella" : "botellas"} en tu carrito. <EntregaEstimada compacta />
        </span>
      </p>
      <Link href="/carrito" className={styles.ver} onClick={() => setAviso(null)}>
        Ver carrito
      </Link>
      <button type="button" className={styles.cerrar} aria-label="Cerrar aviso" onClick={() => setAviso(null)}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
