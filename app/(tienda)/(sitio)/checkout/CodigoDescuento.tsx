"use client";

import { useState, type KeyboardEvent } from "react";
import { Button } from "@/app/_ui/Button";
import { TextField } from "@/app/_ui/Field";
import { Icon } from "@/app/_ui/Icon";
import styles from "./checkout.module.css";

// Campo de código de descuento del checkout. Solo aparece cuando hay campañas activas (o ya hay un código aplicado).
// `destacado` (9 dic 2026): abierto y en un recuadro, justo antes de "Continuar al pago". No es un <form> propio
// porque vive dentro del formulario del checkout: se aplica con el botón o con Enter. El descuento lo calcula el
// servidor.

export type CodigoAplicado = { codigo: string; textoPublico: string; descuento: number };

export function CodigoDescuento({
  aplicado,
  error,
  editable,
  onAplicar,
  onQuitar,
  destacado = false,
}: {
  aplicado: CodigoAplicado | null;
  error: string | null;
  editable: boolean;
  onAplicar: (codigo: string) => Promise<boolean>;
  onQuitar: () => void;
  destacado?: boolean;
}) {
  const [abierto, setAbierto] = useState(destacado);
  const [texto, setTexto] = useState("");
  const [aplicando, setAplicando] = useState(false);

  if (aplicado) {
    return (
      <div className={`${styles.codigo} ${destacado ? styles.codigoDestacado : ""}`} aria-live="polite">
        <p className={styles.codigoOk}>
          <Icon name="check" size={16} /> Código <strong>{aplicado.codigo}</strong> aplicado
          {editable && (
            <button type="button" className={styles.linkBtn} onClick={onQuitar}>
              Quitar
            </button>
          )}
        </p>
        {aplicado.textoPublico && <p className={styles.codigoTexto}>{aplicado.textoPublico}</p>}
      </div>
    );
  }
  if (!editable) return null;

  async function enviar() {
    if (!texto.trim() || aplicando) return;
    setAplicando(true);
    const ok = await onAplicar(texto);
    setAplicando(false);
    if (ok) setTexto("");
  }

  if (!abierto && !error) {
    return (
      <button type="button" className={`${styles.linkBtn} ${styles.codigoAbrir}`} onClick={() => setAbierto(true)} aria-expanded={false}>
        ¿Tienes un código de descuento?
      </button>
    );
  }
  return (
    <div className={`${styles.codigo} ${destacado ? styles.codigoDestacado : ""}`} role="group" aria-labelledby={destacado ? "codigo-titulo" : undefined}>
      {destacado && (
        <p id="codigo-titulo" className={styles.codigoTitulo}>
          <Icon name="tag" size={16} /> ¿Tienes un código de descuento? Aplícalo antes de continuar.
        </p>
      )}
      <div className={styles.codigoFila}>
        <TextField
          label="Código de descuento"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={24}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "codigo-error" : undefined}
          autoFocus={abierto && !destacado}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
            // Enter aplica el código (y no envía el formulario del checkout).
            if (e.key !== "Enter") return;
            e.preventDefault();
            void enviar();
          }}
        />
        <Button type="button" variant="secondary" loading={aplicando} disabled={!texto.trim()} onClick={() => void enviar()}>
          Aplicar
        </Button>
      </div>
      {error && (
        <p id="codigo-error" className={styles.codigoError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
