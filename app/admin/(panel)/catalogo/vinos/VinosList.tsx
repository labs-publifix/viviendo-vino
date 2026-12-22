"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { BottlePlaceholder } from "@/app/_ui/BottlePlaceholder";
import { ButtonLink } from "@/app/_ui/Button";
import { Icon } from "@/app/_ui/Icon";
import { pesos } from "@/lib/admin/catalogo-rules";
import { estadoInventario } from "@/lib/inventario/rules";
import styles from "../catalogo.module.css";
import { Existencias } from "./Existencias";
import { Select } from "../../_ui/Select";
import { marcarDestacado } from "../actions";
import { MAX_DESTACADOS, MIN_DESTACADOS } from "@/lib/catalog/destacados";

type Vino = {
  id: string;
  nombre: string;
  productor: string;
  anada: string;
  aliadoId: string;
  aliado: string;
  /** null para el rol Aliado: no ve el precio público. */
  precioCentavos: number | null;
  precioAntesCentavos: number | null;
  precioAliadoCentavos: number | null;
  imagen: string | null;
  existencias: number;
  apartadas: number;
  activo: boolean;
  destacado: boolean;
  tipo: string;
};
type Filtro = "" | "con" | "pocas" | "agotados" | "ocultos" | "destacados";
const TIPOS = ["tinto", "blanco", "rosado", "espumoso"] as const;
const TIPO_LABEL: Record<string, string> = { blanco: "Blanco", rosado: "Rosado", tinto: "Tinto", espumoso: "Espumoso" };

/**
 * Lista de vinos. `editable`: admin (precios, textos, fotos). `inventario`: puede mover existencias (admin y el
 * aliado con sus vinos); atención solo las consulta.
 */
export function VinosList({ vinos, aliados, editable, inventario, verAliado, filtroInicial = "" }: { vinos: Vino[]; aliados: { id: string; nombre: string }[]; editable: boolean; inventario: boolean; verAliado: boolean; filtroInicial?: string }) {
  const [query, setQuery] = useState("");
  const [filtro, setFiltro] = useState<Filtro>((["con", "pocas", "agotados", "ocultos"] as string[]).includes(filtroInicial) ? (filtroInicial as Filtro) : "");
  const [tipo, setTipo] = useState("");
  const [aliado, setAliado] = useState("");
  // Existencias que cambiaron en esta pantalla (para que los filtros y cuentas sigan al momento).
  const [vivas, setVivas] = useState<Record<string, number>>({});
  // Destacados en portada: cambian al momento en pantalla y se guardan en el servidor.
  const [marcas, setMarcas] = useState<Record<string, boolean>>({});
  const [errorDestacado, setErrorDestacado] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const esDestacado = (v: Vino) => marcas[v.id] ?? v.destacado;
  const alternarDestacado = (v: Vino) => {
    const nuevo = !esDestacado(v);
    setErrorDestacado(null);
    setMarcas((m) => ({ ...m, [v.id]: nuevo }));
    startTransition(async () => {
      const r = await marcarDestacado(v.id, nuevo);
      if (r.error) {
        setMarcas((m) => ({ ...m, [v.id]: !nuevo }));
        setErrorDestacado(r.error);
      }
    });
  };
  const q = useDeferredValue(query.trim().toLowerCase());
  const stock = (v: Vino) => vivas[v.id] ?? v.existencias;
  const cumple = (v: Vino, f: Filtro) => {
    if (f === "ocultos") return !v.activo;
    if (f === "destacados") return esDestacado(v);
    if (f === "") return true;
    if (!v.activo) return false;
    const e = estadoInventario(stock(v));
    return f === "con" ? e !== "agotado" : f === "pocas" ? e === "pocas" : e === "agotado";
  };

  const shown = useMemo(
    () =>
      vinos.filter(
        (v) =>
          (!q || `${v.nombre} ${v.productor} ${verAliado ? v.aliado : ""}`.toLowerCase().includes(q)) &&
          (!tipo || v.tipo === tipo) &&
          (!aliado || v.aliadoId === aliado) &&
          cumple(v, filtro),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cumple depende de vivas
    [vinos, q, tipo, aliado, filtro, vivas, marcas],
  );
  const cuenta = (f: Filtro) => vinos.filter((v) => cumple(v, f)).length;

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Icon name="search" size={18} />
          <span className="vv-sr-only">Buscar vino</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={verAliado ? "Buscar por nombre, productor o aliado" : "Buscar por nombre o productor"} autoComplete="off" />
        </label>
        <div className={styles.selects}>
          {new Set(vinos.map((v) => v.tipo)).size > 1 && (
            <Select variant="filter" label="Filtrar por tipo" hideLabel value={tipo} onChange={setTipo} options={[{ value: "", label: "Todos los tipos" }, ...TIPOS.filter((t) => vinos.some((v) => v.tipo === t)).map((t) => ({ value: t, label: TIPO_LABEL[t] }))]} />
          )}
          {verAliado && aliados.length > 1 && (
            <Select variant="filter" label="Filtrar por aliado" hideLabel value={aliado} onChange={setAliado} options={[{ value: "", label: "Todos los aliados" }, ...aliados.map((a) => ({ value: a.id, label: a.nombre }))]} />
          )}
          {editable && (
            <ButtonLink href="/admin/catalogo/vinos/nuevo" size="md">
              Agregar vino
            </ButtonLink>
          )}
        </div>
      </div>
      <div className={styles.segments} role="group" aria-label="Filtrar por estado">
        {(
          [
            ["", "Todos", vinos.length],
            ["con", "Con existencias", cuenta("con")],
            ["pocas", "Pocas (3 o menos)", cuenta("pocas")],
            ["agotados", "Agotados", cuenta("agotados")],
            ...(editable ? [["ocultos", "Ocultos", cuenta("ocultos")], ["destacados", "Destacados en portada", cuenta("destacados")]] : []),
          ] as [Filtro, string, number][]
        ).map(([f, label, n]) => (
          <button key={f} type="button" className={styles.segment} aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
            {label} <span>{n}</span>
          </button>
        ))}
      </div>
      {!editable && (
        <p className={styles.lock}>
          <Icon name="info" size={16} />
          {inventario
            ? " Lleva aquí las botellas que tienes de cada vino: con − y + se guarda solo. Los precios, textos y fotos los cambia Viviendo Vino."
            : " Consulta cuántas botellas hay de cada vino. Las cambian el administrador y el aliado."}
        </p>
      )}

      {editable && (
        <p className={styles.lock} role={errorDestacado ? "alert" : undefined}>
          <Icon name="star" size={16} />
          {errorDestacado ??
            ` Marca con la estrella los vinos de "Vinos destacados" en la portada (se muestran hasta ${MAX_DESTACADOS}, solo los que tienen existencias). También se marcan al editar cada vino. Con menos de ${MIN_DESTACADOS}, la portada completa la fila con otros vinos.`}
        </p>
      )}

      {shown.length === 0 ? (
        <div className={styles.empty}>
          <Icon name="bottle" size={24} />
          <p>{vinos.length === 0 ? "Todavía no hay vinos." : "Nada coincide con tu búsqueda."}</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {shown.map((v) => (
            <li key={v.id} className={`${styles.row} ${v.activo ? "" : styles.rowMuted}`}>
              <span className={styles.thumb} aria-hidden="true">
                {v.imagen ? (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura del catálogo
                  <img src={v.imagen} alt="" width={44} height={59} loading="lazy" />
                ) : (
                  <BottlePlaceholder kind={v.tipo === "espumoso" ? "sparkling" : "still"} label="" />
                )}
              </span>
              <div className={styles.body}>
                <Link href={`/admin/catalogo/vinos/${v.id}`} className={styles.name}>
                  {v.nombre}
                </Link>
                <p className={styles.meta}>
                  {v.productor} · {TIPO_LABEL[v.tipo] ?? v.tipo}
                </p>
                {editable && (
                  <button
                    type="button"
                    className={`${styles.star} ${esDestacado(v) ? styles.starOn : ""}`}
                    aria-pressed={esDestacado(v)}
                    onClick={() => alternarDestacado(v)}
                  >
                    <Icon name="star" size={16} /> {esDestacado(v) ? "Destacado en portada" : "Destacar en portada"}
                    <span className="vv-sr-only">: {v.nombre}</span>
                  </button>
                )}
                {(verAliado || !v.activo) && (
                  <p className={styles.meta}>
                    {verAliado && <span className={styles.aliado}>Aliado: {v.aliado}</span>}
                    {!v.activo && <span className={styles.hidden}>{verAliado ? " · " : ""}Oculto en la tienda</span>}
                  </p>
                )}
              </div>
              {v.precioCentavos === null ? (
                // Rol Aliado: solo su precio acordado.
                <p className={styles.price}>
                  {v.precioAliadoCentavos !== null ? pesos(v.precioAliadoCentavos) : "—"}
                  <span>tu precio por botella</span>
                </p>
              ) : (
                <p className={styles.price}>
                  {v.precioAntesCentavos && v.precioAntesCentavos > v.precioCentavos && (
                    <s className={styles.priceBefore}>
                      <span className="vv-sr-only">Antes </span>
                      {pesos(v.precioAntesCentavos)}
                    </s>
                  )}
                  {pesos(v.precioCentavos)}
                  <span>
                    {v.precioAliadoCentavos !== null
                      ? `acordado ${pesos(v.precioAliadoCentavos)} · margen ${Math.round(((v.precioCentavos - v.precioAliadoCentavos) * 100) / v.precioCentavos)} %`
                      : editable
                        ? "por botella · sin precio acordado"
                        : "por botella"}
                  </span>
                </p>
              )}
              <Existencias
                id={v.id}
                nombre={v.nombre}
                existencias={v.existencias}
                apartadas={v.apartadas}
                editable={inventario}
                onCambio={(n) => setVivas((x) => ({ ...x, [v.id]: n }))}
              />
              <Link href={`/admin/catalogo/vinos/${v.id}`} className={styles.edit}>
                {editable ? "Editar" : "Ver"}
                <span className="vv-sr-only"> {v.nombre}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
