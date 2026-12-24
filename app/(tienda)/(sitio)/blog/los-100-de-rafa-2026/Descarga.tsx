"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/app/_ui/Button";
import { Checkbox, TextField } from "@/app/_ui/Field";
import { Icon } from "@/app/_ui/Icon";
import { Notice } from "@/app/_ui/Notice";
import { evento } from "@/lib/analytics";
import styles from "./descarga.module.css";

// "Descarga la revista digital": correo + aviso de privacidad (obligatorio) y novedades (opcional). El servidor guarda
// el correo y responde con un enlace firmado que vence. A GA4 solo va la ubicación del botón, nunca el correo.

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ERROR = "No pudimos preparar tu descarga. Intenta de nuevo en un momento.";
type Errores = { email?: string; consent?: string; form?: string };

export function DescargaRevista({ ubicacion, tone = "light", variant = "primary" }: { ubicacion: "arriba" | "mitad" | "final"; tone?: "light" | "dark"; variant?: "primary" | "secondary" }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const abierto = useRef<number | null>(null);
  const [errores, setErrores] = useState<Errores>({});
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState<{ url: string; correo: string | null } | null>(null);

  function abrir() {
    setErrores({});
    abierto.current = Date.now();
    dialogo.current?.showModal();
    evento("top100_descarga_solicitada", { ubicacion });
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const faltan: Errores = {};
    if (!CORREO.test(email)) faltan.email = "Revisa tu correo: falta algo, como la @ o el dominio.";
    if (data.get("consent") !== "on") faltan.consent = "Acepta el aviso de privacidad para descargar la revista.";
    setErrores(faltan);
    if (Object.keys(faltan).length > 0) {
      form.querySelector<HTMLElement>(faltan.email ? "[name=email]" : "[name=consent]")?.focus();
      return;
    }
    setEnviando(true);
    try {
      const marketing = data.get("marketing") === "on";
      const res = await fetch("/api/top100/revista", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, consent: true, marketing, website: String(data.get("website") ?? ""), startedAt: abierto.current ?? undefined }),
      });
      const r = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; correo?: boolean; error?: string } | null;
      if (!res.ok || !r?.ok || !r.url) throw new Error(r?.error ?? ERROR);
      setListo({ url: r.url, correo: r.correo ? email : null });
      evento("generate_lead", { tipo: "revista", slug: "los-100-de-rafa-2026" });
      evento("top100_correo_guardado", { ubicacion, novedades: marketing });
    } catch (err) {
      setErrores({ form: err instanceof Error && err.message !== "Failed to fetch" ? err.message : ERROR });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <Button type="button" tone={tone} variant={variant} size="lg" onClick={abrir}>
        <Icon name="download" size={18} /> Descarga la revista digital
      </Button>
      <dialog ref={dialogo} className={styles.dialogo} aria-labelledby={titulo}>
        <form method="dialog" className={styles.cerrar}>
          <button type="submit" aria-label="Cerrar">
            <Icon name="close" size={20} />
          </button>
        </form>
        <div className={styles.portada} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- portada ya optimizada */}
          <img src="/img/top100/portada-320.webp" alt="" width={320} height={569} loading="lazy" />
        </div>
        <div className={styles.cuerpo}>
          <p className={styles.etiqueta}>Guía · Edición 2026</p>
          <h2 id={titulo}>Los 100 de Rafa 2026</h2>
          {listo ? (
            <div className={styles.listo} role="status">
              <p>
                Tu revista está lista. El enlace funciona durante una hora.
                {listo.correo && ` También la enviamos a ${listo.correo}; si no la ves, busca en spam o en promociones.`}
              </p>
              <a className={styles.bajar} href={listo.url} rel="nofollow" onClick={() => evento("top100_pdf_abierto", { ubicacion })}>
                <Icon name="download" size={18} /> Descargar PDF (1.4 MB)
              </a>
            </div>
          ) : (
            <form className={styles.form} noValidate onSubmit={enviar}>
              <p>Los cien vinos con sus notas, en PDF. Déjanos tu correo y descárgala.</p>
              <TextField name="email" type="email" label="Correo" autoComplete="email" inputMode="email" error={errores.email} />
              <Checkbox
                name="consent"
                error={errores.consent}
                label={
                  <>
                    Acepto el{" "}
                    <Link href="/privacidad" target="_blank">
                      aviso de privacidad
                    </Link>
                    .
                  </>
                }
              />
              <Checkbox name="marketing" label="Quiero recibir novedades de Viviendo Vino (opcional)." />
              <div className={styles.trampa} aria-hidden="true">
                <label>
                  Sitio web
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
                </label>
              </div>
              {errores.form && <Notice kind="error">{errores.form}</Notice>}
              <Button type="submit" block size="lg" loading={enviando}>
                {enviando ? "Preparando…" : "Obtener la revista"}
              </Button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
