"use client";

import Link from "next/link";
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { AgregarVino } from "@/app/_ui/AgregarVino";
import { Button } from "@/app/_ui/Button";
import { Chip } from "@/app/_ui/Chip";
import { Icon } from "@/app/_ui/Icon";
import { Price } from "@/app/_ui/Price";
import { Select } from "@/app/_ui/Select";
import { PAISES, TIPO_LABEL, TOP100, type Pais, type Tipo, type VinoTop } from "@/lib/top100/datos";
import { activos, filtrar, SIN_FILTROS, type Filtros, type Orden } from "@/lib/top100/filtros";
import { Bandera } from "./Bandera";
import styles from "./lista.module.css";

// Los 100: una sola tabla. En escritorio se ve como tabla con encabezado fijo; en celular y tableta cada vino es una
// tarjeta (mismo HTML, otro acomodo) y los filtros viven en un panel que sube desde abajo. Los role= explícitos
// conservan la tabla para lectores de pantalla aunque CSS cambie el display.

/** Lo que se vende, leído del catálogo en vivo por el servidor. */
export type EnTienda = { nombre: string; precio: number; antes: number | null; disponible: boolean; stock: number | null; foto: string | null };

const ORDENES: { id: Orden; texto: string }[] = [
  { id: "lugar", texto: "Lugar" },
  { id: "puntaje", texto: "Puntaje" },
  { id: "precioPlacer", texto: "Precio-placer" },
];
const TIPOS = Object.keys(TIPO_LABEL) as Tipo[];
const FALTA_PP = TOP100.some((v) => v.precioPlacer === null);

type PropsFiltros = { f: Filtros; cambiar: (c: Partial<Filtros>) => void };

const Solo = ({ f, cambiar }: PropsFiltros) => (
  <label className={styles.solo}>
    <input type="checkbox" checked={f.tienda} onChange={(e) => cambiar({ tienda: e.target.checked })} />
    Solo en la tienda
  </label>
);

/** Escritorio: menús con el diseño del sitio. */
function Controles({ f, cambiar }: PropsFiltros) {
  return (
    <div className={styles.controles}>
      <Select label="País" value={f.pais} onChange={(v) => cambiar({ pais: v as Pais | "" })} options={[{ value: "", label: "Todos" }, ...PAISES.map((p) => ({ value: p.pais, label: `${p.pais} (${p.vinos})` }))]} />
      <Select label="Tipo" value={f.tipo} onChange={(v) => cambiar({ tipo: v as Tipo | "" })} options={[{ value: "", label: "Todos" }, ...TIPOS.map((t) => ({ value: t, label: TIPO_LABEL[t] }))]} />
      <Select label="Ordenar por" value={f.orden} onChange={(v) => cambiar({ orden: v as Orden })} options={ORDENES.map((o) => ({ value: o.id, label: o.texto }))} />
      <Solo f={f} cambiar={cambiar} />
    </div>
  );
}

/** Celular: todas las opciones a la vista, para tocar una vez. */
function ControlesPanel({ f, cambiar }: PropsFiltros) {
  const id = useId();
  const grupo = (titulo: string, opciones: { valor: string; texto: React.ReactNode }[], actual: string, elegir: (v: string) => void) => (
    <div role="group" aria-labelledby={`${id}${titulo}`} className={styles.grupo}>
      <p id={`${id}${titulo}`}>{titulo}</p>
      <div>
        {opciones.map((o) => (
          <Chip key={o.valor} pressed={actual === o.valor} onClick={() => elegir(o.valor)}>
            {o.texto}
          </Chip>
        ))}
      </div>
    </div>
  );
  return (
    <div className={styles.controles}>
      <Solo f={f} cambiar={cambiar} />
      {grupo("País", [{ valor: "", texto: "Todos" }, ...PAISES.map((p) => ({ valor: p.pais, texto: `${p.pais} (${p.vinos})` }))], f.pais, (v) => cambiar({ pais: v as Pais | "" }))}
      {grupo("Tipo", [{ valor: "", texto: "Todos" }, ...TIPOS.map((t) => ({ valor: t, texto: TIPO_LABEL[t] }))], f.tipo, (v) => cambiar({ tipo: v as Tipo | "" }))}
      {grupo("Ordenar por", ORDENES.map((o) => ({ valor: o.id, texto: o.texto })), f.orden, (v) => cambiar({ orden: v as Orden }))}
    </div>
  );
}

function Encabezado({ texto, activo, ordenar }: { texto: string; activo: boolean; ordenar: () => void }) {
  return (
    <button type="button" className={styles.ordenar} data-activo={activo || undefined} onClick={ordenar}>
      {texto} <Icon name="chevron" size={12} />
    </button>
  );
}

function Fila({ v, tienda }: { v: VinoTop; tienda?: EnTienda }) {
  const [abierta, setAbierta] = useState(false);
  const id = `nota-${v.lugar}`;
  return (
    <tbody role="rowgroup" className={`${styles.vino} ${tienda ? styles.enTienda : ""}`}>
      <tr role="row" className={styles.fila}>
        <td role="cell" className={styles.lugar}>
          <span className="vv-sr-only">Lugar </span>
          {v.lugar}
        </td>
        <th role="rowheader" scope="row" className={styles.nombre}>
          {tienda?.foto && (
            // eslint-disable-next-line @next/next/no-img-element -- foto del catálogo, ya optimizada
            <img src={tienda.foto} alt="" width={880} height={1184} loading="lazy" decoding="async" className={styles.foto} />
          )}
          <span className={styles.titulo}>
            {tienda && <span className={styles.sello}>En Viviendo Vino</span>}
            {tienda ? <Link href={`/vinos/${v.slug}`}>{v.nombre}</Link> : <span>{v.nombre}</span>}
            <button type="button" className={styles.ver} aria-expanded={abierta} aria-controls={id} onClick={() => setAbierta((a) => !a)}>
              Nota de cata<span className="vv-sr-only"> de {v.nombre}</span> <Icon name="chevron" size={14} />
            </button>
          </span>
        </th>
        <td role="cell" className={styles.productor}>
          {v.productor}
        </td>
        <td role="cell" className={styles.anada}>
          {v.anada ?? <span title="Sin añada">S/A</span>}
        </td>
        <td role="cell" className={styles.pais}>
          <Bandera pais={v.pais} /> {v.pais}
        </td>
        <td role="cell" className={styles.region}>
          {v.region || "—"}
        </td>
        <td role="cell" className={styles.tipo}>
          <i data-tipo={v.tipo} aria-hidden="true" /> {TIPO_LABEL[v.tipo]}
        </td>
        <td role="cell" className={styles.puntaje}>
          <span className={styles.rotulo}>Puntaje</span>
          <b>{v.puntaje}</b>
          <small>/100</small>
        </td>
        <td role="cell" className={styles.pp}>
          <span className={styles.rotulo}>Precio-placer</span>
          {v.precioPlacer === null ? (
            <span className={styles.sinPp}>
              <span aria-hidden="true">—</span>
              <span className="vv-sr-only">sin nota</span>
            </span>
          ) : (
            <>
              <b>{v.precioPlacer}</b>
              <small>/30</small>
            </>
          )}
        </td>
        <td role="cell" className={styles.compra}>
          {tienda && (
            <div className={styles.compraDentro}>
              <Price cents={tienda.precio} compareCents={tienda.antes} size="sm" />
              {tienda.disponible ? <AgregarVino slug={v.slug!} nombre={tienda.nombre} stock={tienda.stock} /> : <span className={styles.agotado}>Agotado por ahora</span>}
            </div>
          )}
        </td>
      </tr>
      <tr role="row" id={id} hidden={!abierta} className={styles.detalle}>
        <td role="cell" colSpan={10}>
          <p>{v.nota}</p>
          <p className={styles.vaCon}>
            <span>Va con</span> {v.vaCon}
          </p>
          {v.calidad !== null && (
            <p className={styles.vaCon}>
              <span>Calidad</span> {v.calidad}/50
              {v.recompra !== null && (
                <>
                  {" "}
                  · <span>Recompra</span> {v.recompra}/20
                </>
              )}
            </p>
          )}
        </td>
      </tr>
    </tbody>
  );
}

export function Lista({ tienda }: { tienda: Record<string, EnTienda> }) {
  const [f, setF] = useState<Filtros>(SIN_FILTROS);
  const panel = useRef<HTMLDialogElement>(null);
  const tituloPanel = useId();
  const texto = useDeferredValue(f.texto);
  const vinos = useMemo(() => filtrar(TOP100, { ...f, texto }, (v) => v.slug !== null && v.slug in tienda), [f, texto, tienda]);
  const cambiar = (c: Partial<Filtros>) => setF((x) => ({ ...x, ...c }));
  const n = activos(f);
  const cuenta = `${vinos.length} ${vinos.length === 1 ? "vino" : "vinos"}`;
  const orden = (o: Orden): "ascending" | "descending" | undefined => (f.orden !== o ? undefined : o === "lugar" ? "ascending" : "descending");

  return (
    <div>
      <div className={styles.barra} role="search" aria-label="Buscar en los 100 vinos">
        <div className={styles.buscar}>
          <Icon name="search" size={18} />
          <input type="search" value={f.texto} onChange={(e) => cambiar({ texto: e.target.value })} placeholder="Vino, productor, región…" aria-label="Buscar por vino, productor, región o maridaje" enterKeyHint="search" />
        </div>
        <div className={styles.enEscritorio}>
          <Controles f={f} cambiar={cambiar} />
        </div>
        <button type="button" className={styles.abrir} onClick={() => panel.current?.showModal()} aria-haspopup="dialog">
          Filtros{n > 0 && <b aria-label={`${n} activos`}>{n}</b>}
        </button>
      </div>
      <div className={styles.cuenta}>
        <p role="status">{cuenta}</p>
        {(n > 0 || f.texto || f.orden !== "lugar") && (
          <button type="button" onClick={() => setF(SIN_FILTROS)}>
            Quitar filtros
          </button>
        )}
      </div>

      <dialog
        ref={panel}
        className={styles.panel}
        aria-labelledby={tituloPanel}
        onClick={(e) => {
          if (e.target === e.currentTarget) panel.current?.close();
        }}
      >
        <div className={styles.panelCuerpo}>
          <div className={styles.panelAlto}>
            <h3 id={tituloPanel}>Filtrar los 100</h3>
            <button type="button" aria-label="Cerrar filtros" onClick={() => panel.current?.close()}>
              <Icon name="close" size={20} />
            </button>
          </div>
          <ControlesPanel f={f} cambiar={cambiar} />
          <Button type="button" block size="lg" onClick={() => panel.current?.close()}>
            Ver {cuenta}
          </Button>
        </div>
      </dialog>

      {vinos.length === 0 ? (
        <p className={styles.vacio}>Ninguno de los cien coincide. Prueba con otra palabra o quita los filtros.</p>
      ) : (
        <table role="table" className={styles.tabla}>
          <caption className="vv-sr-only">Los 100 vinos de Rafa Aguirre, edición 2026</caption>
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col" aria-sort={orden("lugar")}>
                <Encabezado texto="N.º" activo={f.orden === "lugar"} ordenar={() => cambiar({ orden: "lugar" })} />
              </th>
              <th role="columnheader" scope="col">Vino</th>
              <th role="columnheader" scope="col">Productor</th>
              <th role="columnheader" scope="col">Añada</th>
              <th role="columnheader" scope="col">País</th>
              <th role="columnheader" scope="col">Región</th>
              <th role="columnheader" scope="col">Tipo</th>
              <th role="columnheader" scope="col" aria-sort={orden("puntaje")}>
                <Encabezado texto="Puntaje" activo={f.orden === "puntaje"} ordenar={() => cambiar({ orden: "puntaje" })} />
              </th>
              <th role="columnheader" scope="col" aria-sort={orden("precioPlacer")}>
                <Encabezado texto="Precio-placer" activo={f.orden === "precioPlacer"} ordenar={() => cambiar({ orden: "precioPlacer" })} />
              </th>
              <th role="columnheader" scope="col">Tienda</th>
            </tr>
          </thead>
          {vinos.map((v) => (
            <Fila key={v.lugar} v={v} tienda={v.slug ? tienda[v.slug] : undefined} />
          ))}
        </table>
      )}
      <p className={styles.pie}>
        Puntaje sobre 100. Precio-placer sobre 30: cuánto disfrutas por lo que pagas.
        {FALTA_PP && " “—”: sin nota."} S/A: sin añada.
      </p>
    </div>
  );
}
