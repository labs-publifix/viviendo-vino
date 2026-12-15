"use client";

import Link from "next/link";
import { useState } from "react";
import { cart, useCart, type Agregado } from "@/lib/cart/store";
import { cantidadDe, MAX_BOTELLAS, type Linea } from "@/lib/cart/lineas";
import { useHydrated } from "@/lib/use-hydrated";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { QuantityStepper } from "./QuantityStepper";
import styles from "./AgregarVino.module.css";

// "Agregar al carrito" (venta por botella, 15 dic 2026). En tarjetas: un botón que agrega una botella. En la ficha:
// se elige cuántas y se agregan. El aviso flotante (AvisoCarrito) confirma; el tope y las existencias los vuelve a
// revisar el servidor.

function textoError(r: Agregado): string | null {
  if (r.ok) return null;
  if (r.reason === "full") return r.caben > 0 ? `Solo caben ${r.caben} botellas más: el máximo es ${MAX_BOTELLAS} por compra.` : `Tu carrito ya tiene ${MAX_BOTELLAS} botellas, el máximo por compra.`;
  return r.left <= 0 ? "Se agotó por ahora." : `Solo ${r.left === 1 ? "queda 1 botella" : `quedan ${r.left} botellas`} y ya están en tu carrito.`;
}

/** Botón compacto para tarjetas de vino. */
export function AgregarVino({ slug, nombre, stock }: { slug: string; nombre: string; stock?: number | null }) {
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  return (
    <div className={styles.compacto}>
      <Button
        variant="secondary"
        aria-label={`Agregar ${nombre} al carrito`}
        onClick={() => {
          const r = cart.agregar(slug, 1, { nombre, stock });
          setError(textoError(r));
          if (r.ok) {
            setListo(true);
            window.setTimeout(() => setListo(false), 1600);
          }
        }}
      >
        {listo ? (
          <>
            <Icon name="check" size={16} /> Agregado
          </>
        ) : (
          "Agregar"
        )}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Ficha del vino: cuántas botellas y "Agregar al carrito". */
export function AgregarVinoFicha({ slug, nombre, stock }: { slug: string; nombre: string; stock?: number | null }) {
  const hydrated = useHydrated();
  const { lineas, botellas } = useCart();
  const [cantidad, setCantidad] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const enCarrito = hydrated ? cantidadDe(lineas, slug) : 0;
  const tope = Math.max(1, Math.min(MAX_BOTELLAS - (hydrated ? botellas : 0), typeof stock === "number" ? stock - enCarrito : MAX_BOTELLAS));

  return (
    <div className={styles.ficha}>
      <div className={styles.fila}>
        <QuantityStepper
          value={cantidad}
          label={nombre}
          min={1}
          contexto="para agregar"
          canIncrement={cantidad < tope}
          onIncrement={() => setCantidad((c) => Math.min(c + 1, tope))}
          onDecrement={() => setCantidad((c) => Math.max(1, c - 1))}
        />
        <Button
          size="lg"
          block
          onClick={() => {
            const r = cart.agregar(slug, cantidad, { nombre, stock });
            setError(textoError(r));
            if (r.ok) setCantidad(1);
          }}
        >
          Agregar al carrito
        </Button>
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {enCarrito > 0 && (
        <p className={styles.ya}>
          <Icon name="check" size={16} /> Tienes {enCarrito} en tu carrito. <Link href="/carrito">Ver carrito</Link>
        </p>
      )}
    </div>
  );
}

/** Varias botellas juntas: un kit prearmado o la caja del quiz. */
export function AgregarVarias({
  items,
  nombre,
  origen,
  children,
  variant = "primary",
  size = "md",
  block,
  onAgregado,
}: {
  items: readonly Linea[];
  nombre: string;
  origen: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  size?: "md" | "lg";
  block?: boolean;
  onAgregado?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className={block ? styles.bloque : styles.compacto}>
      <Button
        variant={variant}
        size={size}
        block={block}
        onClick={() => {
          const r = cart.agregarVarias(items, { nombre, origen });
          setError(textoError(r));
          if (r.ok) onAgregado?.();
        }}
      >
        {children}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
