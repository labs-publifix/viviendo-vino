"use client";

import { useEffect, useState } from "react";
import type { Wine } from "@/lib/catalog/types";
import { WineCard } from "@/app/_ui/WineCard";
import { MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { etiquetaSeleccion } from "@/lib/seleccion";
import styles from "./vinos.module.css";

// Vinos del catálogo con filtros (reestructura del 16 dic 2026): por tipo y, si hay más de una, por selección. Sin
// JavaScript se ven todos, agrupados por tipo, con sus anclas (#tintos…). La selección también llega por enlace
// (/vinos?seleccion=…), por ejemplo desde la tarjeta de una selección en la portada.

type Categoria = { slug: string; name: string; intro: string };
type Seleccion = { id: string; name: string };

export function CatalogoVinos({ wines, categories, selections }: { wines: Wine[]; categories: Categoria[]; selections: Seleccion[] }) {
  const [tipo, setTipo] = useState("");
  const [seleccion, setSeleccion] = useState("");

  // Filtro inicial desde la dirección (?seleccion=…&tipo=…). Un ancla de tipo (#tintos) no filtra: solo baja.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const s = p.get("seleccion") ?? "";
    const t = p.get("tipo") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la dirección una vez, al abrir
    if (selections.some((g) => g.id === s)) setSeleccion(s);
    if (categories.some((c) => c.slug === t)) setTipo(t);
  }, [selections, categories]);

  // Del menú (Vinos › Tintos…) llega un ancla de tipo: se quitan los filtros para que esa sección se vea.
  useEffect(() => {
    const alCambiar = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (categories.some((c) => c.slug === h)) {
        setTipo("");
        setSeleccion("");
        requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView());
      }
    };
    window.addEventListener("hashchange", alCambiar);
    return () => window.removeEventListener("hashchange", alCambiar);
  }, [categories]);

  const elegir = (t: string, s: string) => {
    setTipo(t);
    setSeleccion(s);
    const p = new URLSearchParams();
    if (s) p.set("seleccion", s);
    if (t) p.set("tipo", t);
    window.history.replaceState(null, "", `/vinos${p.size ? `?${p}` : ""}#vinos`);
  };

  const visibles = wines.filter((w) => (!seleccion || w.selection === seleccion) && (!tipo || w.category === tipo));
  const total = visibles.length;
  const cuentaTipo = (slug: string) => wines.filter((w) => (!seleccion || w.selection === seleccion) && (!slug || w.category === slug)).length;
  const cuentaSel = (id: string) => wines.filter((w) => (!tipo || w.category === tipo) && (!id || w.selection === id)).length;

  return (
    <div id="vinos" className={styles.vinos}>
      <div className={styles.filtros}>
        <div className={styles.chips} role="group" aria-label="Filtrar por tipo de vino">
          <button type="button" className={styles.chip} aria-pressed={tipo === ""} onClick={() => elegir("", seleccion)}>
            Todos <span>{cuentaTipo("")}</span>
          </button>
          {categories.map((c) => (
            <button key={c.slug} type="button" className={styles.chip} aria-pressed={tipo === c.slug} onClick={() => elegir(c.slug, seleccion)} disabled={cuentaTipo(c.slug) === 0}>
              {c.name} <span>{cuentaTipo(c.slug)}</span>
            </button>
          ))}
        </div>
        {selections.length > 1 && (
          <div className={styles.chips} role="group" aria-label="Filtrar por selección">
            <button type="button" className={styles.chip} aria-pressed={seleccion === ""} onClick={() => elegir(tipo, "")}>
              Todas las selecciones
            </button>
            {selections.map((g) => (
              <button key={g.id} type="button" className={styles.chip} aria-pressed={seleccion === g.id} onClick={() => elegir(tipo, g.id)}>
                {etiquetaSeleccion(g.name)} <span>{cuentaSel(g.id)}</span>
              </button>
            ))}
          </div>
        )}
        <p className={styles.resultado} role="status">
          {total} {total === 1 ? "vino" : "vinos"}
          {seleccion ? ` de ${etiquetaSeleccion(selections.find((g) => g.id === seleccion)?.name ?? "")}` : ""}
        </p>
      </div>

      {categories.map((c, i) => {
        const list = visibles.filter((w) => w.category === c.slug);
        if (list.length === 0) return null;
        return (
          <section key={c.slug} id={c.slug} className={styles.category} aria-labelledby={`${c.slug}-title`}>
            <div className={styles.categoryHead}>
              <NumberedLabel n={i + 1}>{c.name}</NumberedLabel>
              <h2 id={`${c.slug}-title`} className={styles.categoryTitle}>
                {c.name}.
              </h2>
              {c.intro && <p className={styles.categoryIntro}>{c.intro}</p>}
              <MonoTag>
                {list.length} {list.length === 1 ? "vino" : "vinos"}
              </MonoTag>
            </div>
            <ul className={styles.grid}>
              {list.map((w) => (
                <li key={w.slug}>
                  <WineCard wine={w} href={`/vinos/${w.slug}`} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {total === 0 && <p className={styles.vacio}>No hay vinos con estos filtros. Prueba con otro tipo o con todas las selecciones.</p>}
    </div>
  );
}
