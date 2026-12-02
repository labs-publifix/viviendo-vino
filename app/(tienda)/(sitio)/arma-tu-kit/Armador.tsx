"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chip } from "@/app/_ui/Chip";
import { KitProgress } from "@/app/_ui/KitProgress";
import { Notice } from "@/app/_ui/Notice";
import { QuantityStepper } from "@/app/_ui/QuantityStepper";
import { Heading, MonoTag, NumberedLabel } from "@/app/_ui/Typography";
import { WineCard, type WineCardState } from "@/app/_ui/WineCard";
import { WineScanLink } from "@/app/_ui/WineScanLink";
import { cart, useCart } from "@/lib/cart/store";
import type { PresetKit, SelectionInfo } from "@/lib/catalog/repo";
import { CATEGORIES, CATEGORY_LABELS, type Category, type Wine } from "@/lib/catalog/types";
import {
  KIT_SIZE,
  addBottle,
  bottleCount,
  bottlesBySlug,
  canAdd,
  kitSelection,
  kitTotalCents,
  quantityOf,
  removeBottle,
  stockMessage,
  validateKit,
  type KitItem,
} from "@/lib/kit/rules";
import { formatMXN, kitSavingsCents } from "@/lib/money";
import styles from "./armador.module.css";

// Armador de kits (Fundamentos C-03 a C-07; kit por aliado desde el 1 dic 2026): la primera botella fija la selección
// (el aliado) y los vinos de otras selecciones se atenúan con "No cabe en este kit". Dentro de la selección todo se
// mezcla (tintos, blancos, rosados y espumosos), con repetición libre y avance "n de 6". Nunca deja pedir más botellas de las que hay
// (contando los demás kits del carrito). El servidor revalida al agregar al carrito.

type Message = { kind: "info" | "ok" | "aviso" | "error"; text: string } | null;
type CategoryFilter = Category | "todos";

export function Armador({ wines, selections, presets }: { wines: Wine[]; selections: SelectionInfo[]; presets: PresetKit[] }) {
  const router = useRouter();
  const { draft, kits } = useCart();
  // Con una sola selección no hay nada que elegir: no se muestran sus filtros ni su nombre en cada tarjeta.
  const multi = selections.length > 1;
  const [selFilter, setSelFilter] = useState<string>("todas");
  const [catFilter, setCatFilter] = useState<CategoryFilter>("todos");
  const [message, setMessage] = useState<Message>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const bySlug = useMemo(() => new Map(wines.map((w) => [w.slug, w])), [wines]);
  const items = draft.items;
  const count = bottleCount(items);
  const selection = kitSelection(items, bySlug);
  const total = kitTotalCents(items, bySlug);
  const savings = kitSavingsCents(items.flatMap((i) => { const w = bySlug.get(i.slug); return w ? [{ quantity: i.quantity, priceCents: w.priceCents, compareAtCents: w.compareAtCents }] : []; }));
  const editing = draft.editing && kits.some((k) => k.id === draft.editing) ? draft.editing : null;
  // Botellas que ya ocupan los demás kits del carrito (el que se edita no cuenta: está en el armador).
  const elsewhere = useMemo(() => bottlesBySlug(kits.filter((k) => k.id !== editing).map((k) => k.items)), [kits, editing]);
  // Cabe(n) estas botellas con lo que ya hay en el carrito.
  const alcanza = (next: KitItem[]) => next.every((i) => { const w = bySlug.get(i.slug); return typeof w?.stock !== "number" || i.quantity + (elsewhere.get(i.slug) ?? 0) <= w.stock; });

  // Enlaces desde el catálogo, la ficha, la portada y el quiz: ?vino=, ?kit=, ?seleccion=, ?editar=, ?vinos=. Se aplican una vez
  // y se limpian de la dirección para que recargar no repita la acción.
  // Lee la dirección y el carrito guardado (sistemas externos al render), por eso actualiza estado aquí.
  /* eslint-disable react-hooks/set-state-in-effect */
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current) return;
    applied.current = true;
    const params = new URLSearchParams(window.location.search);
    if ([...params.keys()].length === 0) return;
    window.history.replaceState(null, "", window.location.pathname);

    const editar = params.get("editar");
    const kit = params.get("kit");
    const vino = params.get("vino");
    const seleccion = params.get("seleccion");

    if (editar) {
      if (cart.editKit(editar)) setMessage({ kind: "info", text: "Estás editando un kit de tu carrito." });
      else setMessage({ kind: "aviso", text: "Ese kit ya no está en tu carrito." });
      return;
    }
    if (kit) {
      const preset = presets.find((p) => p.slug === kit);
      if (!preset) return setMessage({ kind: "aviso", text: "Ese kit ya no está disponible. Arma el tuyo." });
      const available = preset.items.every((i) => bySlug.get(i.slug)?.available);
      if (!available) return setMessage({ kind: "aviso", text: `Una botella de “${preset.name}” está agotada. Arma el tuyo.` });
      const items = preset.items.map((i) => ({ slug: i.slug, quantity: i.quantity }));
      const corto = items.find((i) => !alcanza([i]));
      if (corto) {
        const w = bySlug.get(corto.slug)!;
        return setMessage({ kind: "aviso", text: `${stockMessage(w.name, Math.max(0, (w.stock ?? 0) - (elsewhere.get(w.slug) ?? 0)))} “${preset.name}” lleva ${corto.quantity}: arma el tuyo.` });
      }
      if (params.get("agregar") === "1") {
        // "Agregar este kit": va directo al carrito después de que el servidor lo revise.
        setSelFilter(preset.selection);
        setMessage({ kind: "info", text: `Agregando “${preset.name}” a tu carrito…` });
        void addPresetToCart(preset.name, preset.slug, items);
        return;
      }
      const editingNow = cart.getState().draft.editing;
      cart.setDraft({ items: preset.items.map((i) => ({ slug: i.slug, quantity: i.quantity })), preset: preset.slug, ...(editingNow ? { editing: editingNow } : {}) });
      setSelFilter(preset.selection);
      return setMessage({ kind: "ok", text: `Cargamos “${preset.name}”. Cambia las botellas que quieras.` });
    }
    const vinos = params.get("vinos");
    if (vinos) {
      // Caja del Quiz IA: "slug:3,slug:2,slug:1". Se carga completa y editable; la marca "quiz:<id>" se pierde
      // si la persona cambia una botella (así se distingue después una compra sin editar).
      const items = vinos
        .split(",")
        .map((part) => part.split(":"))
        .map(([slug, n]) => ({ slug, quantity: Number(n) }));
      const check = validateKit(items, new Map(wines.map((w) => [w.slug, { slug: w.slug, name: w.name, selection: w.selection, priceCents: w.priceCents, available: w.available }])));
      if (!check.ok) {
        return setMessage({ kind: "aviso", text: `No pudimos cargar tu caja del quiz: ${check.message}` });
      }
      const quiz = params.get("quiz");
      const editingNow = cart.getState().draft.editing;
      cart.setDraft({
        items: check.lines.map((l) => ({ slug: l.slug, quantity: l.quantity })),
        ...(quiz && /^[0-9a-f-]{36}$/i.test(quiz) ? { preset: `quiz:${quiz.toLowerCase()}` } : {}),
        ...(editingNow ? { editing: editingNow } : {}),
      });
      setSelFilter(check.selection);
      return setMessage({ kind: "ok", text: "Cargamos tu caja del quiz. Cambia las botellas que quieras." });
    }
    if (vino) {
      const wine = bySlug.get(vino);
      if (!wine) return;
      setSelFilter(wine.selection);
      const current = cart.getState().draft;
      const check = canAdd(current.items, vino, bySlug, elsewhere);
      if (check.ok) {
        cart.setDraft({ ...current, items: addBottle(current.items, vino, bySlug) });
        return setMessage({ kind: "ok", text: `Agregamos ${wine.name} a tu kit.` });
      }
      if (check.reason === "other-selection") {
        return setError(`${wine.name} es de ${selectionName(wine.selection)} y tu kit es de ${selectionName(kitSelection(current.items, bySlug))}. Vacía el kit para empezar con otra selección.`);
      }
      if (check.reason === "full") return setMessage({ kind: "aviso", text: "Tu kit ya tiene 6 botellas. Quita una para agregar otra." });
      if (check.reason === "sold-out") return setMessage({ kind: "aviso", text: `${wine.name} está agotado por ahora.` });
      if (check.reason === "no-stock") return setMessage({ kind: "aviso", text: `${stockMessage(wine.name, check.left)}${elsewhere.get(vino) ? " Contamos las de tus otros kits." : " Ya están en tu kit."}` });
      return;
    }
    if (seleccion && selections.some((g) => g.id === seleccion)) setSelFilter(seleccion);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar a la página
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function addPresetToCart(name: string, slug: string, presetItems: KitItem[]) {
    try {
      const res = await fetch("/api/carrito/validar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kits: [{ items: presetItems }] }),
      });
      const data = await res.json().catch(() => null);
      const kit = data?.kits?.[0];
      if (!res.ok || !kit) throw new Error(data?.error ?? "No pudimos agregar el kit. Intenta de nuevo.");
      if (!kit.ok) {
        setMessage({ kind: "aviso", text: `${kit.message} Arma el tuyo.` });
        return;
      }
      const saved = cart.addKit(presetItems, slug);
      if (!saved.ok) {
        setMessage({ kind: "aviso", text: "Tu carrito ya tiene 10 kits, el máximo por pedido." });
        return;
      }
      router.replace("/carrito?agregado=1");
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : `No pudimos agregar “${name}”. Intenta de nuevo.` });
    }
  }

  function selectionName(id: string | null) {
    return selections.find((g) => g.id === id)?.name ?? "otra selección";
  }

  function update(next: KitItem[], preset?: string) {
    setError(null);
    setMessage(null);
    cart.setDraft({ items: next, ...(editing ? { editing } : {}), ...(preset ? { preset } : {}) });
  }

  // El + sigue activo al llegar al límite de existencias: al tocarlo explica cuántas quedan (un botón apagado no
  // dice por qué).
  const add = (slug: string) => {
    const check = canAdd(items, slug, bySlug, elsewhere);
    if (!check.ok && check.reason === "no-stock") {
      const name = bySlug.get(slug)?.name ?? "este vino";
      return setError(elsewhere.get(slug) ? `${stockMessage(name, check.left)} Contamos las de tus otros kits.` : stockMessage(name, check.left));
    }
    update(addBottle(items, slug, bySlug, elsewhere));
  };
  const remove = (slug: string) => update(removeBottle(items, slug));

  function clear() {
    setError(null);
    setMessage(null);
    cart.clearDraft();
  }

  function cancelEdit() {
    cart.cancelEdit();
    setMessage(null);
    setError(null);
    router.push("/carrito");
  }

  async function addToCart() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/carrito/validar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kits: [{ items }] }),
      });
      const data = await res.json().catch(() => null);
      const kit = data?.kits?.[0];
      if (!res.ok || !kit) throw new Error(data?.error ?? "No pudimos revisar tu kit. Intenta de nuevo.");
      if (!kit.ok) {
        setError(kit.message);
        return;
      }
      const saved = cart.commitDraft();
      if (!saved.ok) {
        setError("Tu carrito ya tiene 10 kits, el máximo por pedido.");
        return;
      }
      router.push(editing ? "/carrito" : "/carrito?agregado=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos revisar tu kit. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  function cardState(w: Wine): WineCardState {
    if (quantityOf(items, w.slug) > 0) return "in-kit";
    if (!w.available) return "sold-out";
    if (selection && w.selection !== selection) return "incompatible";
    return "default";
  }

  // Secciones: con varias selecciones, una por selección; con una, una por tipo de vino (como el catálogo).
  const categories = CATEGORIES.filter((c) => wines.some((w) => w.category === c));
  const byCategory = (list: Wine[]) => (catFilter === "todos" ? list : list.filter((w) => w.category === catFilter));
  type Seccion = { key: string; title: string; tag: string; text: string; list: Wine[]; other: boolean };
  const secciones: Seccion[] = multi
    ? selections
        .filter((g) => selFilter === "todas" || g.id === selFilter)
        .map((g) => ({
          key: g.id,
          title: g.name,
          tag: `Kit de ${formatMXN(g.kitMinCents)}${g.kitMaxCents !== g.kitMinCents ? ` a ${formatMXN(g.kitMaxCents)}` : ""}`,
          text: g.description,
          list: byCategory(wines.filter((w) => w.selection === g.id)),
          other: Boolean(selection && selection !== g.id),
        }))
    : categories
        .filter((c) => catFilter === "todos" || c === catFilter)
        .map((c) => {
          const list = wines.filter((w) => w.category === c);
          return { key: c, title: CATEGORY_LABELS[c], tag: `${list.length} ${list.length === 1 ? "vino" : "vinos"}`, text: "", list, other: false };
        });
  const lines = items.map((i) => ({ ...i, wine: bySlug.get(i.slug) })).filter((l): l is KitItem & { wine: Wine } => Boolean(l.wine));

  const progressProps = {
    count,
    totalCents: total,
    savingsCents: savings,
    selectionName: selection ? selectionName(selection) : null,
    error,
    loading: saving,
    completeLabel: editing ? "Guardar cambios" : "Agregar kit al carrito",
    onAddToCart: addToCart,
    onClear: clear,
  };

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <NumberedLabel>Armador</NumberedLabel>
        <Heading level={1} size="section">
          {editing ? "Edita tu kit." : "Arma tu kit."}
        </Heading>
        <p className={styles.lede}>
          {multi
            ? `Elige ${KIT_SIZE} botellas de una misma selección: tintos, blancos, rosados y espumosos, mezclados como quieras. Repite las que quieras. El envío ya va en el precio.`
            : `Elige ${KIT_SIZE} botellas: tintos, blancos, rosados y espumosos, mezclados como quieras. Repite las que quieras. El envío ya va en el precio.`}
        </p>
        {!editing && <WineScanLink>¿No sabes cuál elegir? Escanea un vino que te gustó y te sugerimos uno parecido</WineScanLink>}
        {editing && (
          <p className={styles.editing}>
            Editando un kit de tu carrito ·{" "}
            <button type="button" className={styles.textBtn} onClick={cancelEdit}>
              Cancelar y volver al carrito
            </button>
          </p>
        )}
      </header>

      <div className={styles.layout}>
        <div className={styles.catalog}>
          {message && (
            <div className={styles.message}>
              <Notice kind={message.kind}>{message.text}</Notice>
            </div>
          )}

          {multi && (
            <div className={styles.filters} role="group" aria-label="Mostrar vinos de la selección">
              <Chip pressed={selFilter === "todas"} onClick={() => setSelFilter("todas")}>
                Todas las selecciones
              </Chip>
              {selections.map((g) => (
                <Chip key={g.id} pressed={selFilter === g.id} onClick={() => setSelFilter(g.id)}>
                  {g.name}
                </Chip>
              ))}
            </div>
          )}

          {categories.length > 1 && (
            <div className={styles.filters} role="group" aria-label="Mostrar vinos por tipo">
              <Chip pressed={catFilter === "todos"} onClick={() => setCatFilter("todos")}>
                Todos
              </Chip>
              {categories.map((c) => (
                <Chip key={c} pressed={catFilter === c} onClick={() => setCatFilter(c)}>
                  {CATEGORY_LABELS[c]}
                </Chip>
              ))}
            </div>
          )}

          {secciones.map((g) => (
            <section key={g.key} className={styles.group} aria-labelledby={`seccion-${g.key}`}>
              <div className={styles.groupHead}>
                <h2 id={`seccion-${g.key}`}>{g.title}</h2>
                <MonoTag>{g.tag}</MonoTag>
                {(g.other || g.text) && (
                  <p>{g.other ? `No cabe en tu kit de ${selectionName(selection)}. Vacía el kit para cambiar de selección.` : g.text}</p>
                )}
              </div>

              {g.list.length === 0 ? (
                <p className={styles.empty}>No hay vinos de este tipo en esta selección.</p>
              ) : (
                <ul className={styles.grid}>
                  {g.list.map((w) => (
                    <li key={w.slug}>
                      <WineCard
                        wine={w}
                        state={cardState(w)}
                        quantity={quantityOf(items, w.slug)}
                        canAdd={count < KIT_SIZE}
                        href={`/vinos/${w.slug}`}
                        onAdd={() => add(w.slug)}
                        onIncrement={() => add(w.slug)}
                        onDecrement={() => remove(w.slug)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <aside className={styles.aside} aria-label="Tu kit">
          <KitProgress {...progressProps} />
          {lines.length > 0 && (
            <ul className={styles.lines} aria-label="Botellas en tu kit">
              {lines.map((l) => (
                <li key={l.slug}>
                  <div className={styles.lineText}>
                    <span className={styles.lineName}>{l.wine.name}</span>
                    <span className={styles.linePrice}>{formatMXN(l.wine.priceCents * l.quantity)}</span>
                  </div>
                  <QuantityStepper
                    value={l.quantity}
                    label={l.wine.name}
                    canIncrement={count < KIT_SIZE}
                    onIncrement={() => add(l.slug)}
                    onDecrement={() => remove(l.slug)}
                  />
                </li>
              ))}
            </ul>
          )}
          {kits.length > 0 && !editing && (
            <p className={styles.cartLink}>
              <Link href="/carrito">
                Tienes {kits.length} {kits.length === 1 ? "kit" : "kits"} en tu carrito
              </Link>
            </p>
          )}
        </aside>
      </div>

      <div className={styles.bar}>
        <KitProgress {...progressProps} variant="bar" />
      </div>
    </div>
  );
}
