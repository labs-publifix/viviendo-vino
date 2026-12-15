import { formatMXN } from "@/lib/money";
import type { Metadata } from "next";
import { getCarritoMetricas } from "@/lib/admin/carritos";
import { periodoDe, PERIODOS } from "@/lib/admin/metricas";
import { requireAdmin } from "@/lib/admin/session";
import { DailyColumns, Funnel, PeriodPicker } from "../_ui/charts";
import { PageHead } from "../_ui/PageHead";
import c from "../_ui/charts.module.css";
import styles from "../_ui/panel.module.css";
import k from "./carritos.module.css";

export const metadata: Metadata = { title: "Carritos" };

const fecha = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric" });

// Carritos (admin y atención): cuánta gente arma un carrito, hasta dónde llega y cuántos se pagan. Sin datos personales.
export default async function Page({ searchParams }: PageProps<"/admin/carritos">) {
  await requireAdmin(["admin", "atencion"]);
  const periodo = periodoDe((await searchParams).periodo);
  const m = await getCarritoMetricas(periodo);
  const n = (v: number) => v.toLocaleString("es-MX");
  return (
    <>
      <PageHead title="Carritos" text="Cuánta gente arma un carrito, hasta dónde llega y cuántos terminan en un pago. Sin datos personales: cada carrito es un número al azar." />
      <div className={c.toolbar}>
        <PeriodPicker base="/admin/carritos" value={periodo} options={PERIODOS} />
        <p>{m.desde ? `Se miden desde el ${fecha.format(new Date(m.desde))}.` : "Todavía no hay carritos medidos: se empiezan a contar con esta versión de la tienda."}</p>
      </div>
      <dl className={styles.stats}>
        <div>
          <dt>Carritos creados</dt>
          <dd>{n(m.creados)}</dd>
        </div>
        <div>
          <dt>Llegaron al checkout · {m.creados ? Math.round((100 * m.checkout) / m.creados) : 0}%</dt>
          <dd>{n(m.checkout)}</dd>
        </div>
        <div>
          <dt>Pagados · {m.conversion}%</dt>
          <dd>{n(m.pagaron)}</dd>
        </div>
        <div>
          <dt>Sin pagar (abandonados)</dt>
          <dd>{n(m.abandonados)}</dd>
        </div>
      </dl>
      <div className={c.grid}>
        <div className={c.wide}>
          <DailyColumns title="Carritos creados por día" days={m.porDia} unit={["carrito", "carritos"]} />
        </div>
        <Funnel title="De la primera botella al pago" steps={m.embudo} note="Carritos creados en el periodo · % respecto a los creados" />
        <section className={c.panel}>
          <header className={c.panelHead}>
            <h2>Pagos iniciados</h2>
          </header>
          <ul className={k.lista}>
            <li>
              <span>Compras que llegaron a “Continuar al pago”</span>
              <strong>{n(m.pagos.iniciados)}</strong>
            </li>
            <li>
              <span>Se pagaron</span>
              <strong>
                {n(m.pagos.pagados)} · {m.pagos.tasa}%
              </strong>
            </li>
            <li>
              <span>No se completaron (vencieron, se rechazaron o el cliente se fue)</span>
              <strong>{n(m.pagos.sinPagar)}</strong>
            </li>
            <li>
              <span>Botellas por carrito (promedio)</span>
              <strong>{m.botellasPromedio ?? "—"}</strong>
            </li>
            <li>
              <span>Ticket promedio de las compras pagadas</span>
              <strong>{m.ticketPromedio === null ? "—" : formatMXN(m.ticketPromedio)}</strong>
            </li>
            <li>
              <span>Compras pagadas con envío gratis</span>
              <strong>
                {n(m.enviosGratis.compras)} · {m.enviosGratis.pct}%
              </strong>
            </li>
          </ul>
          <p className={k.nota}>“Pagos iniciados” sale de los pedidos y tiene datos desde la apertura de la tienda; no cuenta los pedidos de prueba.</p>
        </section>
      </div>
    </>
  );
}
