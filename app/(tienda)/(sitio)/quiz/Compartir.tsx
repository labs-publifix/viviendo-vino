"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/app/_ui/Button";
import { Icon } from "@/app/_ui/Icon";
import { track } from "@/lib/quiz/client";
import styles from "./plan.module.css";

// Compartir el resultado del quiz: hoja de compartir del teléfono (con la tarjeta del perfil), enlace o tarjeta para
// historias.

export function Compartir({ id, perfil }: { id: string; perfil: { id: string; nombre: string } }) {
  const [status, setStatus] = useState<"" | "copiado" | "error" | "tarjeta">("");
  const card = useRef<File | null>(null);
  const url = () => `${window.location.origin}/quiz/r/${id}?origen=compartido`;
  const cardUrl = `/quiz/tarjeta/${perfil.id}`;
  const text = `Soy ${perfil.nombre}. ¿Y tú? Descubre qué vino va con tu plan en Viviendo Vino.`;

  // La tarjeta se descarga antes del clic: Web Share con archivos exige que la llamada sea inmediata.
  useEffect(() => {
    let alive = true;
    fetch(cardUrl)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (alive && b) card.current = new File([b], `perfil-${perfil.id}.png`, { type: "image/png" });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cardUrl, perfil.id]);

  async function share() {
    const link = url();
    try {
      const files = card.current ? [card.current] : [];
      if (files.length && navigator.canShare?.({ files })) {
        await navigator.share({ files, text: `${text} ${link}` });
        track("compartido", { quiz_id: id });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: perfil.nombre, text, url: link });
        track("compartido", { quiz_id: id });
        return;
      }
      await copy();
    } catch (err) {
      // Cerrar la hoja de compartir no es un error.
      if (err instanceof DOMException && err.name === "AbortError") return;
      await copy();
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setStatus("copiado");
      track("copiado", { quiz_id: id });
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className={styles.compartir}>
      <Button type="button" variant="secondary" onClick={share}>
        <Icon name="share" size={18} /> Compartir
      </Button>
      <a
        className={styles.enlace}
        href={cardUrl}
        download={`perfil-${perfil.id}.png`}
        onClick={() => {
          setStatus("tarjeta");
          track("tarjeta", { quiz_id: id });
        }}
      >
        <Icon name="instagram" size={18} /> Tarjeta para historias
      </a>
      <p role="status" aria-live="polite">
        {status === "copiado"
          ? "Enlace copiado."
          : status === "error"
            ? `Copia este enlace: ${url()}`
            : status === "tarjeta"
              ? "Listo, se descargó tu tarjeta. Súbela a tus historias y etiqueta a @viviendovino."
              : ""}
      </p>
    </div>
  );
}
