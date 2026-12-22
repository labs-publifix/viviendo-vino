"use client";

import { useState, useTransition } from "react";
import { Checkbox } from "@/app/_ui/Field";
import c from "../../_ui/charts.module.css";
import { guardarQuizEnPortada } from "./actions";

/** Interruptor: la portada abre con el Quiz IA (encendido) o con el hero de Rafa (apagado). Se guarda al tocarlo. */
export function PortadaQuiz({ encendido }: { encendido: boolean }) {
  const [on, setOn] = useState(encendido);
  const [mensaje, setMensaje] = useState("");
  const [guardando, guardar] = useTransition();
  return (
    <section className={c.panel} style={{ marginBottom: 16 }} aria-label="Quiz en la portada">
      <Checkbox
        label="La portada abre con el Quiz IA"
        hint="Apagado, vuelve la portada con la foto de Rafa y el quiz queda más abajo. El cambio se ve en la tienda en un momento."
        checked={on}
        disabled={guardando}
        onChange={(e) => {
          const v = e.target.checked;
          setOn(v);
          setMensaje("");
          guardar(async () => {
            const r = await guardarQuizEnPortada(v);
            if (!r.ok) setOn(!v);
            setMensaje(r.mensaje);
          });
        }}
      />
      <p role="status" style={{ margin: 0, minHeight: "1.5em", fontSize: 14, color: "var(--muted)" }}>
        {guardando ? "Guardando…" : mensaje}
      </p>
    </section>
  );
}
