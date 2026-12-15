"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/app/_ui/Button";
import { Checkbox, TextField } from "@/app/_ui/Field";
import { Notice } from "@/app/_ui/Notice";
import { apoyoDe, type Tarifa, type TarifaInput } from "@/lib/envio/rules";
import { formatMXN, formatMXNExacto } from "@/lib/money";
import { guardarConfigEnvio, guardarTabla, quitarTablaPropia, type EnvioState } from "./actions";
import styles from "../config.module.css";
import e from "./envios.module.css";

export type AliadoEnvio = { id: string; nombre: string; alias: string; cp: string; tabla: Tarifa[] | null };

type Props = {
  sinSql: boolean;
  ventaPorBotella: boolean;
  umbralCentavos: number;
  apoyoBps: number;
  maxBotellas: number;
  estandar: Tarifa[];
  aliados: AliadoEnvio[];
};

const pesos = (c: number) => (c / 100).toFixed(2).replace(/\.00$/, "");
const aFilas = (t: Tarifa[]): TarifaInput[] => t.map((x) => ({ hasta: String(x.hastaBotellas), cobro: pesos(x.cobroCentavos), costo: pesos(x.costoCentavos) }));

export function EnviosPanel(p: Props) {
  const [state, action, pending] = useActionState<EnvioState, FormData>(guardarConfigEnvio, {});
  const [editando, setEditando] = useState<string | null>(null);

  if (p.sinSql) {
    return (
      <Notice kind="aviso" title="Falta el SQL de venta por botella">
        Corre el SQL de la F1 en Supabase para configurar los envíos.
      </Notice>
    );
  }

  return (
    <div className={styles.stack}>
      <form action={action} className={`${styles.section} ${styles.form}`}>
        <div className={styles.sectionHead}>
          <div>
            <h2>Reglas de envío</h2>
            <p>Valen para todas las selecciones. Cada selección se envía por separado y se calcula sola.</p>
          </div>
        </div>
        <Checkbox
          name="venta_por_botella"
          defaultChecked={p.ventaPorBotella}
          label="Venta por botella encendida"
          hint="Apagada, la tienda no deja pagar (muestra “Estamos actualizando la tienda”). Úsala solo si algo falla."
        />
        <div className={styles.twoCols}>
          <TextField
            name="umbral"
            label="Envío gratis desde (MXN, por selección)"
            inputMode="decimal"
            required
            defaultValue={pesos(p.umbralCentavos)}
            error={state.errors?.umbral}
            hint="Si las botellas de una selección suman esto o más, su envío es gratis. 0 = nunca gratis."
          />
          <TextField
            name="apoyo"
            label="Apoyo al aliado por envío gratis (%)"
            inputMode="decimal"
            required
            defaultValue={String(p.apoyoBps / 100)}
            error={state.errors?.apoyo}
            hint="Parte del costo real de las guías que Viviendo Vino le paga cuando el envío fue gratis."
          />
          <TextField
            name="max"
            label="Tope de botellas por compra"
            inputMode="numeric"
            required
            defaultValue={String(p.maxBotellas)}
            error={state.errors?.max}
          />
        </div>
        {state.error && <Notice kind="error">{state.error}</Notice>}
        {state.ok && state.message && <Notice kind="ok">{state.message}</Notice>}
        <div className={styles.actions}>
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar reglas"}
          </Button>
        </div>
      </form>

      <section className={styles.section} aria-labelledby="tabla-estandar">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="tabla-estandar">Tabla estándar</h2>
            <p>
              Lo que paga el cliente según las botellas de una selección, y lo que cuestan de verdad las guías (de ahí sale el
              apoyo). La usan todos los aliados sin tabla propia.
            </p>
          </div>
          {editando !== "" && (
            <Button type="button" variant="secondary" onClick={() => setEditando("")}>
              Editar
            </Button>
          )}
        </div>
        {editando === "" ? (
          <EditorTabla aliadoId={null} inicial={p.estandar} max={p.maxBotellas} onListo={() => setEditando(null)} />
        ) : (
          <VistaTabla tabla={p.estandar} apoyoBps={p.apoyoBps} />
        )}
      </section>

      <section className={styles.section} aria-labelledby="por-aliado">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="por-aliado">Por aliado</h2>
            <p>Código postal de origen y, si hace falta, una tabla propia con sus costos reales. El código postal se edita en Aliados.</p>
          </div>
        </div>
        <ul className={e.aliados}>
          {p.aliados.map((a) => (
            <li key={a.id} className={e.aliado}>
              <div className={e.aliadoHead}>
                <div>
                  <p className={e.aliadoNombre}>
                    {a.nombre} <span>· {a.alias || "sin nombre en la tienda"}</span>
                  </p>
                  <p className={e.aliadoMeta}>
                    {a.cp ? `Sale de CP ${a.cp}` : "Falta su código postal de origen"} · {a.tabla ? "Tabla propia" : "Usa la tabla estándar"}
                  </p>
                </div>
                {editando !== a.id && (
                  <div className={styles.actions}>
                    <Button type="button" variant="secondary" onClick={() => setEditando(a.id)}>
                      {a.tabla ? "Editar su tabla" : "Darle tabla propia"}
                    </Button>
                    {a.tabla && <QuitarTabla id={a.id} />}
                  </div>
                )}
              </div>
              {editando === a.id && <EditorTabla aliadoId={a.id} inicial={a.tabla ?? p.estandar} max={p.maxBotellas} onListo={() => setEditando(null)} />}
              {a.tabla && editando !== a.id && <VistaTabla tabla={a.tabla} apoyoBps={p.apoyoBps} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function VistaTabla({ tabla, apoyoBps }: { tabla: Tarifa[]; apoyoBps: number }) {
  return (
    <div className={e.scroller}>
      <table className={e.tabla}>
        <thead>
          <tr>
            <th scope="col">Botellas</th>
            <th scope="col">Cobro al cliente</th>
            <th scope="col">Costo real de guías</th>
            <th scope="col">Apoyo si es gratis</th>
          </tr>
        </thead>
        <tbody>
          {tabla.map((t, i) => (
            <tr key={t.hastaBotellas}>
              <td>{i === 0 ? `1 a ${t.hastaBotellas}` : tabla[i - 1].hastaBotellas + 1 === t.hastaBotellas ? String(t.hastaBotellas) : `${tabla[i - 1].hastaBotellas + 1} a ${t.hastaBotellas}`}</td>
              <td>{formatMXN(t.cobroCentavos)}</td>
              <td>{formatMXNExacto(t.costoCentavos)}</td>
              <td>{formatMXNExacto(apoyoDe(t.costoCentavos, { apoyoBps }))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EditorTabla({ aliadoId, inicial, max, onListo }: { aliadoId: string | null; inicial: Tarifa[]; max: number; onListo: () => void }) {
  const [filas, setFilas] = useState<TarifaInput[]>(aFilas(inicial));
  const [aviso, setAviso] = useState<EnvioState | null>(null);
  const [pending, start] = useTransition();
  const set = (i: number, k: keyof TarifaInput, v: string) => setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  return (
    <div className={styles.form}>
      <p className={styles.hint}>Cada renglón cubre desde el renglón anterior + 1 hasta “Hasta botellas”. El último tiene que llegar a {max}.</p>
      <div className={e.scroller}>
        <table className={e.tabla}>
          <thead>
            <tr>
              <th scope="col">Hasta botellas</th>
              <th scope="col">Cobro al cliente (MXN)</th>
              <th scope="col">Costo real de guías (MXN)</th>
              <th scope="col">
                <span className="vv-sr-only">Quitar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i}>
                <td>
                  <input className={e.input} inputMode="numeric" aria-label={`Hasta botellas, renglón ${i + 1}`} value={f.hasta} onChange={(x) => set(i, "hasta", x.target.value)} />
                </td>
                <td>
                  <input className={e.input} inputMode="decimal" aria-label={`Cobro al cliente, renglón ${i + 1}`} value={f.cobro} onChange={(x) => set(i, "cobro", x.target.value)} />
                </td>
                <td>
                  <input className={e.input} inputMode="decimal" aria-label={`Costo real de guías, renglón ${i + 1}`} value={f.costo} onChange={(x) => set(i, "costo", x.target.value)} />
                </td>
                <td>
                  <button type="button" className={styles.textBtn} onClick={() => setFilas((fs) => fs.filter((_, j) => j !== i))}>
                    Quitar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {aviso?.error && <Notice kind="error">{aviso.error}</Notice>}
      <div className={styles.actions}>
        <Button type="button" variant="secondary" onClick={() => setFilas((fs) => [...fs, { hasta: "", cobro: "", costo: "" }])}>
          Agregar renglón
        </Button>
        <Button
          type="button"
         
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await guardarTabla(aliadoId, filas);
              setAviso(r);
              if (r.ok) onListo();
            })
          }
        >
          {pending ? "Guardando…" : "Guardar tabla"}
        </Button>
        <Button type="button" variant="link" onClick={onListo}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function QuitarTabla({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className={styles.textBtn} disabled={pending} onClick={() => start(async () => setError((await quitarTablaPropia(id)).error ?? null))}>
        Usar la estándar
      </button>
      {error && <span className={styles.fieldError}>{error}</span>}
    </>
  );
}
