import type { Metadata } from "next";
import { periodoDe, PERIODOS } from "@/lib/admin/metricas";
import { requireAdmin } from "@/lib/admin/session";
import { getVozMetricas } from "@/lib/admin/voz";
import { pct } from "@/lib/admin/voz-rules";
import { BarList, DailyColumns, Funnel, Panel, PeriodPicker } from "../_ui/charts";
import { PageHead } from "../_ui/PageHead";
import c from "../_ui/charts.module.css";
import styles from "../_ui/panel.module.css";
import t from "../_ui/table.module.css";
import v from "./voz.module.css";

export const metadata: Metadata = { title: "La voz de Rafa" };

const fecha = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric" });
const n = (x: number) => x.toLocaleString("es-MX");

// La voz de Rafa (admin y atención): cuánta gente escucha los audios de cada vino, hasta dónde y si después lo agrega
// al carrito. Sin datos personales.
export default async function Page({ searchParams }: PageProps<"/admin/voz">) {
  await requireAdmin(["admin", "atencion"]);
  const periodo = periodoDe((await searchParams).periodo);
  const m = await getVozMetricas(periodo);
  // Todos los vinos con audio, también los que nadie ha escuchado en el periodo.
  const filas = [...m.vinos, ...m.conAudio.filter((a) => !m.vinos.some((x) => x.slug === a.slug)).map((a) => ({ ...a, escuchas: 0, mitad: 0, completas: 0, carrito: 0 }))];
  return (
    <>
      <PageHead title="La voz de Rafa" text="Cuánta gente escucha los audios de cada vino, hasta dónde llega y si después agrega ese vino al carrito. Sin datos personales: cada persona es un número al azar." />
      <div className={c.toolbar}>
        <PeriodPicker base="/admin/voz" value={periodo} options={PERIODOS} />
        <p>
          {m.sinTabla
            ? "Falta correr el SQL de métricas de la voz de Rafa: todavía no se guardan las escuchas."
            : m.desde
              ? `Se miden desde el ${fecha.format(new Date(m.desde))}.`
              : "Todavía no hay escuchas medidas: se empiezan a contar con esta versión de la tienda."}
        </p>
      </div>
      <dl className={styles.stats}>
        <div>
          <dt>Escuchas</dt>
          <dd>{n(m.escuchas)}</dd>
        </div>
        <div>
          <dt>Personas que escucharon</dt>
          <dd>{n(m.oyentes)}</dd>
        </div>
        <div>
          <dt>Completas · {pct(m.completas, m.escuchas)}%</dt>
          <dd>{n(m.completas)}</dd>
        </div>
        <div>
          <dt>Después lo agregaron al carrito · {pct(m.carrito, m.escuchas)}%</dt>
          <dd>{n(m.carrito)}</dd>
        </div>
      </dl>
      <div className={c.grid}>
        <div className={c.wide}>
          <DailyColumns title="Escuchas por día" days={m.porDia} unit={["escucha", "escuchas"]} />
        </div>
        <Funnel title="Hasta dónde escuchan" steps={m.embudo} note="Escuchas del periodo · % respecto a las que empezaron" />
        <BarList title="Desde dónde le dan play" items={m.origenes} total={m.escuchas} empty="Sin escuchas en este periodo." />
        <div className={c.wide}>
          <Panel title="Por vino" note="Escuchas que empezaron en el periodo. “Al carrito”: después de escucharlo, en la misma visita, agregó ese vino.">
            {filas.length === 0 ? (
              <p className={v.vacio}>Ningún vino tiene audio todavía.</p>
            ) : (
              <div className={v.scroller}>
                <table className={t.table}>
                  <thead>
                    <tr>
                      <th scope="col">Vino</th>
                      <th scope="col" className={v.num}>Escuchas</th>
                      <th scope="col" className={v.num}>Llegaron a la mitad</th>
                      <th scope="col" className={v.num}>Completas</th>
                      <th scope="col" className={v.num}>Al carrito</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => (
                      <tr key={f.slug}>
                        <td className={`${t.primary} ${v.vino}`}>{f.nombre}</td>
                        <td className={v.num} data-label="Escuchas">{n(f.escuchas)}</td>
                        <td className={v.num} data-label="Llegaron a la mitad">{f.escuchas ? `${n(f.mitad)} · ${pct(f.mitad, f.escuchas)}%` : "—"}</td>
                        <td className={v.num} data-label="Completas">{f.escuchas ? `${n(f.completas)} · ${pct(f.completas, f.escuchas)}%` : "—"}</td>
                        <td className={v.num} data-label="Al carrito">{f.escuchas ? `${n(f.carrito)} · ${pct(f.carrito, f.escuchas)}%` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
