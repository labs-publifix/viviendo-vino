"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/app/_ui/Button";
import { TextArea } from "@/app/_ui/Field";
import { Notice } from "@/app/_ui/Notice";
import { AUDIO_MAX_BYTES, BARRAS, picosDe, TEXTO_MAX, tiempo, type AudioVino } from "@/lib/audio/rules";
import { guardarAudio, quitarAudio, type AudioState } from "../audio-actions";
import styles from "../catalogo.module.css";

// La voz de Rafa en la ficha del panel. Al elegir el archivo, el navegador lo decodifica para sacar la duración y la
// forma de onda (la tienda la dibuja sin descargar el audio); el servidor revisa todo de nuevo.

type Leido = { archivo: File; url: string; segundos: number; picos: number[] };

async function leerAudio(f: File): Promise<Leido> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const buf = await ctx.decodeAudioData(await f.arrayBuffer());
    const canal = buf.getChannelData(0);
    const paso = Math.max(1, Math.floor(canal.length / 40000));
    const muestras = new Float32Array(Math.floor(canal.length / paso));
    for (let i = 0; i < muestras.length; i++) muestras[i] = canal[i * paso];
    return { archivo: f, url: URL.createObjectURL(f), segundos: buf.duration, picos: picosDe(muestras, BARRAS) };
  } finally {
    void ctx.close();
  }
}

function Forma({ picos }: { picos: number[] }) {
  return (
    <span className={styles.audioOnda} aria-hidden="true">
      {picos.map((h, i) => (
        <i key={i} style={{ height: `${Math.max(10, h)}%` }} />
      ))}
    </span>
  );
}

export function AudioRafa({ id, nombre, audio }: { id: string; nombre: string; audio: AudioVino | null }) {
  const [leido, setLeido] = useState<Leido | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [texto, setTexto] = useState(audio?.texto ?? "");
  const [quitando, startQuitar] = useTransition();
  const [guardando, startGuardar] = useTransition();
  const [aviso, setAviso] = useState<AudioState | null>(null);
  // Esta sección vive dentro del formulario del vino: no puede ser otro <form>, así que arma su propio envío.
  const guardar = () =>
    startGuardar(async () => {
      const form = new FormData();
      form.set("id", id);
      form.set("texto", texto);
      if (leido) {
        form.set("audio", leido.archivo);
        form.set("segundos", String(leido.segundos));
        form.set("picos", JSON.stringify(leido.picos));
      }
      const r = await guardarAudio({}, form);
      if (r.ok) setLeido(null);
      setAviso(r);
    });
  useEffect(() => () => void (leido && URL.revokeObjectURL(leido.url)), [leido]);

  const actual = leido ? { url: leido.url, segundos: leido.segundos, picos: leido.picos } : audio;

  return (
    <section className={styles.card} aria-labelledby="voz-rafa">
      <h3 id="voz-rafa">La voz de Rafa</h3>
      <p className={styles.small}>Audio de 40 a 55 segundos en el que Rafa cuenta por qué eligió {nombre}. Suena en la foto del vino, en su ficha y en el reproductor de la tienda.</p>
      {actual ? (
        <div className={styles.audioActual}>
          <Forma picos={actual.picos} />
          <audio controls preload="none" src={actual.url} className={styles.audioControl} />
          <p className={styles.small}>
            {tiempo(actual.segundos)} {leido ? "· Archivo nuevo, todavía sin guardar." : "· Publicado en la tienda."}
          </p>
        </div>
      ) : (
        <p className={styles.small}>Este vino todavía no tiene audio.</p>
      )}

      <div className={styles.audioForm}>
        <label className={styles.file}>
          <input
            type="file"
            accept="audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a"
            onChange={async (ev) => {
              const f = ev.target.files?.[0];
              setErrorArchivo(null);
              setAviso(null);
              if (!f) return;
              if (f.size > AUDIO_MAX_BYTES) return setErrorArchivo("El audio pesa demasiado. Usa un MP3 de menos de 3 MB.");
              setLeyendo(true);
              try {
                setLeido(await leerAudio(f));
              } catch {
                setErrorArchivo("No pudimos leer ese audio. Prueba con un MP3.");
              } finally {
                setLeyendo(false);
              }
            }}
          />
          <span>{leyendo ? "Leyendo audio…" : actual ? "Cambiar audio" : "Subir audio"}</span>
        </label>
        <p className={styles.small}>MP3 o M4A, menos de 3 MB. Volumen recomendado: −16 LUFS, como los demás audios.</p>
        {errorArchivo && <p className={styles.err}>{errorArchivo}</p>}

        <TextArea
          label="Lo que dice Rafa (transcripción)"
          rows={5}
          maxLength={TEXTO_MAX}
          optional
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          hint="Se muestra en la ficha con “Leer lo que dice Rafa”. Ayuda a quien no puede escuchar y a Google."
        />

        {aviso?.error && <Notice kind="error">{aviso.error}</Notice>}
        {aviso?.ok && aviso.message && <Notice kind="ok">{aviso.message}</Notice>}

        <div className={styles.audioAcciones}>
          <Button type="button" onClick={guardar} disabled={guardando || leyendo || (!leido && !audio)}>
            {guardando ? "Guardando…" : leido ? "Guardar audio" : "Guardar transcripción"}
          </Button>
          {audio && !leido && (
            <Button
              type="button"
              variant="link"
              disabled={quitando}
              onClick={() => {
                if (!confirm(`¿Quitar el audio de ${nombre}? El vino seguirá en la tienda, sin la voz de Rafa.`)) return;
                startQuitar(async () => setAviso(await quitarAudio(id)));
              }}
            >
              {quitando ? "Quitando…" : "Quitar audio"}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
