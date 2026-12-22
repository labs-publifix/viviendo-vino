"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/app/_ui/Button";
import { Checkbox, TextField } from "@/app/_ui/Field";
import { Icon } from "@/app/_ui/Icon";
import { Notice } from "@/app/_ui/Notice";
import { Price } from "@/app/_ui/Price";
import { AROMAS, EJES_PERFIL, NIVELES_PERFIL, NOMBRE_EJE, OCASIONES, PLATOS, ROLES, type PerfilInput } from "@/lib/admin/alta-rules";
import { centavosATexto, pesos, precioACentavos, TIPOS } from "@/lib/admin/catalogo-rules";
import { comisionMPEstimada, MARGEN_MINIMO_BPS, margenBotella, precioMinimo } from "@/lib/admin/pedidos-rules";
import { MAX_DESTACADOS } from "@/lib/catalog/destacados";
import { discountPercent } from "@/lib/money";
import { eliminarVino, guardarVino, type VinoState } from "../actions";
import styles from "../catalogo.module.css";
import { recortarFoto } from "../../_ui/foto";
import { Select } from "../../_ui/Select";

export type VinoDatos = {
  id?: string;
  slug?: string;
  aliadoId: string;
  nombre_oficial: string;
  productor: string;
  categoria_slug: string;
  tipo: string;
  uva: string;
  region: string;
  denominacion: string;
  anada: string;
  volumen_ml: string;
  grado_alcohol: string;
  precioCentavos: number | null;
  precioAntesCentavos: number | null;
  /** Precio acordado con el aliado (neto, con IVA y envío). */
  precioAliadoCentavos: number | null;
  premio: string;
  puntuacion: string;
  puntuacion_fuente: string;
  descripcion: string;
  descripcion_aliado: string;
  imagen: string | null;
  activo: boolean;
  destacado: boolean;
  kits: string[];
  /** Perfil de sabor (Quiz IA y Wine Scan); vacío si aún no tiene. */
  perfil: PerfilInput;
};
type Opcion = { id: string; nombre: string; aliadoId?: string; margenMinimoBps?: number | null };

const TIPO_LABEL: Record<string, string> = { blanco: "Blanco", rosado: "Rosado", tinto: "Tinto", espumoso: "Espumoso" };
// Mismo formato que las 19 fotos actuales de la tienda.
const FOTO_W = 880;
const FOTO_H = 1184;

export function VinoForm({ vino, categorias, aliados, inventario, audio, vendido = false, otrosDestacados = 0 }: { vino: VinoDatos; categorias: { slug: string; nombre: string }[]; aliados: Opcion[]; inventario?: ReactNode; audio?: ReactNode; vendido?: boolean; /** Cuántos otros vinos ya están destacados. */ otrosDestacados?: number }) {
  const router = useRouter();
  const nuevo = !vino.id;
  const [v, setV] = useState({
    ...vino,
    precio: vino.precioCentavos ? centavosATexto(vino.precioCentavos) : "",
    precio_antes: vino.precioAntesCentavos ? centavosATexto(vino.precioAntesCentavos) : "",
    precio_aliado: vino.precioAliadoCentavos ? centavosATexto(vino.precioAliadoCentavos) : "",
  });
  const [descPct, setDescPct] = useState("");
  const [confirmarMargen, setConfirmarMargen] = useState(false);
  const [foto, setFoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(vino.imagen);
  const [fotoError, setFotoError] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [state, action, saving] = useActionState<VinoState, FormData>(async (prev, form) => {
    if (foto) form.set("foto", foto);
    const r = await guardarVino(prev, form);
    if (r.ok && nuevo && r.id) router.replace(`/admin/catalogo/vinos/${r.id}?guardado=1`);
    if (r.ok) setFoto(null);
    return r;
  }, {});
  useEffect(() => () => void (preview?.startsWith("blob:") && URL.revokeObjectURL(preview)), [preview]);

  const e = state.errors ?? {};
  const set = (k: string) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: ev.target.value }));
  const precioNuevo = precioACentavos(v.precio);
  const precioAntes = v.precio_antes.trim() ? precioACentavos(v.precio_antes) : null;
  const descuento = precioNuevo ? discountPercent(precioAntes, precioNuevo) : null;
  const acordado = precioACentavos(v.precio_aliado);
  const margenMinimoBps = aliados.find((a) => a.id === v.aliadoId)?.margenMinimoBps ?? MARGEN_MINIMO_BPS;
  const margen = precioNuevo && acordado ? margenBotella(precioNuevo, acordado) : null;
  const minimo = acordado ? precioMinimo(acordado, margenMinimoBps) : null;
  // Mercado Pago por botella, estimado sobre un kit de 6 de este vino.
  const mpBotella = precioNuevo ? Math.round(comisionMPEstimada(precioNuevo * 6) / 6) : 0;
  const margenBajo = margen !== null && margen.bps < margenMinimoBps;
  const cambioPrecio = !nuevo && vino.precioCentavos !== null && precioNuevo !== null && precioNuevo !== vino.precioCentavos;

  return (
    <form action={action} className={styles.form} noValidate>
      <div className={styles.formHead}>
        <Link href="/admin/catalogo/vinos" className={styles.back}>
          <Icon name="arrow" size={16} /> Vinos
        </Link>
        <h2 className={styles.formTitle}>{nuevo ? "Agregar vino" : vino.nombre_oficial}</h2>
      </div>
      {state.ok && state.message && <Notice kind="ok">{state.message}</Notice>}
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {Object.keys(e).length > 0 && <Notice kind="error">Revisa los campos marcados.</Notice>}
      {vino.id && <input type="hidden" name="id" value={vino.id} />}

      <div className={styles.formGrid}>
        <div className={styles.formMain}>
          <section className={styles.card}>
            <h3>Datos del vino</h3>
            {nuevo ? (
              <Select
                name="aliado_id"
                label="Aliado"
                value={v.aliadoId}
                onChange={(x) => setV((o) => ({ ...o, aliadoId: x }))}
                placeholder="Elige el aliado"
                error={e.aliado_id}
                hint="Quién lo vende y lo envía. En la tienda se ve con su nombre de selección; un kit prearmado solo lleva vinos de un mismo aliado."
                options={aliados.map((a) => ({ value: a.id, label: a.nombre }))}
              />
            ) : (
              <div className={styles.fijo}>
                <span>Aliado</span>
                <strong>{aliados.find((a) => a.id === v.aliadoId)?.nombre ?? "—"}</strong>
                <small>No se cambia: si este vino lo vende otro aliado, dalo de alta como un vino nuevo de ese aliado.</small>
              </div>
            )}
            <TextField name="nombre_oficial" label="Nombre (como en la etiqueta)" value={v.nombre_oficial} onChange={set("nombre_oficial")} required error={e.nombre_oficial} />
            <div className={styles.twoCols}>
              <TextField name="productor" label="Productor" value={v.productor} onChange={set("productor")} required error={e.productor} />
              <Select name="tipo" label="Tipo" value={v.tipo} onChange={(x) => setV((o) => ({ ...o, tipo: x }))} placeholder="Elige" error={e.tipo} options={TIPOS.map((t) => ({ value: t, label: TIPO_LABEL[t] }))} />
              <Select
                name="categoria_slug"
                label="Categoría"
                value={v.categoria_slug}
                onChange={(x) => setV((o) => ({ ...o, categoria_slug: x }))}
                placeholder="Elige"
                error={e.categoria_slug}
                options={categorias.map((c) => ({ value: c.slug, label: c.nombre }))}
              />
              <TextField name="uva" label="Uva" optional value={v.uva} onChange={set("uva")} error={e.uva} />
              <TextField name="region" label="Región" optional value={v.region} onChange={set("region")} error={e.region} />
              <TextField name="denominacion" label="Denominación" optional value={v.denominacion} onChange={set("denominacion")} hint="DOC, DOCG, IGT…" error={e.denominacion} />
              <TextField name="anada" label="Añada" optional inputMode="numeric" maxLength={4} value={v.anada} onChange={set("anada")} error={e.anada} />
              <TextField name="volumen_ml" label="Volumen (ml)" inputMode="numeric" value={v.volumen_ml} onChange={set("volumen_ml")} error={e.volumen_ml} />
              <TextField name="grado_alcohol" label="Alcohol (%)" optional inputMode="decimal" value={v.grado_alcohol} onChange={set("grado_alcohol")} error={e.grado_alcohol} />
            </div>
            <TextField name="premio" label="Premio" optional value={v.premio} onChange={set("premio")} hint="Solo premios confirmados, con concurso y año." error={e.premio} />
            <div className={styles.twoCols}>
              <TextField name="puntuacion" label="Calificación (de 1 a 100 puntos)" optional inputMode="numeric" maxLength={3} value={v.puntuacion} onChange={set("puntuacion")} hint="Se ve en la tarjeta y en la ficha del vino. Vacío = no se muestra." error={e.puntuacion} />
              <TextField name="puntuacion_fuente" label="Quién la califica" optional maxLength={80} value={v.puntuacion_fuente} onChange={set("puntuacion_fuente")} hint="El crítico, la guía o el concurso. Se muestra junto a los puntos." error={e.puntuacion_fuente} />
            </div>
          </section>

          <section className={styles.card}>
            <h3>Textos</h3>
            <label className={styles.textarea}>
              <span>Descripción para la tienda</span>
              <textarea name="descripcion" rows={4} value={v.descripcion} onChange={set("descripcion")} aria-invalid={e.descripcion ? true : undefined} />
              <small className={e.descripcion ? styles.err : undefined}>{e.descripcion ?? `${v.descripcion.length} de 600 caracteres. Un dato y una opinión, en voz de marca.`}</small>
            </label>
            <label className={styles.textarea}>
              <span>
                Texto del aliado <em>(interno, no se publica)</em>
              </span>
              <textarea name="descripcion_aliado" rows={3} value={v.descripcion_aliado} onChange={set("descripcion_aliado")} />
              {e.descripcion_aliado && <small className={styles.err}>{e.descripcion_aliado}</small>}
            </label>
          </section>
          <PerfilSabor perfil={vino.perfil} tipo={v.tipo} errores={e} />
        </div>

        <aside className={styles.formSide}>
          <section className={styles.card}>
            <h3>En la tienda</h3>
            <Checkbox name="activo" label="Mostrar en la tienda" checked={v.activo} onChange={(ev) => setV((o) => ({ ...o, activo: ev.target.checked }))} hint="Si lo apagas, el vino deja de verse y no se puede comprar." />
            <Checkbox
              name="destacado"
              label="Destacar en la portada"
              checked={v.destacado}
              onChange={(ev) => setV((o) => ({ ...o, destacado: ev.target.checked }))}
              hint={`Aparece en “Vinos destacados”, lo primero de la tienda en la portada. Se muestran hasta ${MAX_DESTACADOS} con existencias; ahora hay ${otrosDestacados} ${otrosDestacados === 1 ? "otro marcado" : "otros marcados"}.`}
            />
            {v.destacado && otrosDestacados >= MAX_DESTACADOS && <p className={styles.small}>Ya hay {otrosDestacados} marcados: quizá este no alcance a verse. Quita la estrella a otro en la lista de vinos.</p>}
            {v.destacado && !v.activo && <p className={styles.small}>Está oculto: no se verá en la portada hasta que lo muestres en la tienda.</p>}
            {vino.kits.length > 0 && <p className={styles.small}>Está en: {vino.kits.join(", ")}. Si lo ocultas, esos kits dejan de verse.</p>}
            {vino.slug && (
              <a href={`/vinos/${vino.slug}`} target="_blank" rel="noopener noreferrer" className={styles.storeLink}>
                Ver en la tienda <Icon name="arrow" size={14} />
              </a>
            )}
          </section>
          {inventario}
          <section className={styles.card}>
            <h3>Precio</h3>
            <TextField
              name="precio_aliado"
              label="Precio acordado con el aliado (MXN)"
              inputMode="decimal"
              value={v.precio_aliado}
              onChange={set("precio_aliado")}
              required
              error={e.precio_aliado}
              hint="Neto por botella, con IVA y sin envío (el envío se cobra aparte). El aliado lo recibe íntegro. No se muestra en la tienda."
            />
            <TextField
              name="precio_antes"
              label="Precio de lista, tachado (MXN)"
              optional
              inputMode="decimal"
              value={v.precio_antes}
              onChange={set("precio_antes")}
              error={e.precio_antes}
              hint="Si lo llenas, la tienda lo muestra tachado con el % de descuento. Déjalo vacío si no hay descuento."
            />
            {precioAntes && (
              <div className={styles.inline}>
                <TextField label="Descuento sobre la lista (%)" inputMode="decimal" value={descPct} onChange={(ev) => setDescPct(ev.target.value)} optional />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!Number(descPct) || Number(descPct) <= 0 || Number(descPct) >= 90}
                  onClick={() => setV((o) => ({ ...o, precio: centavosATexto(Math.round((precioAntes * (1 - Number(descPct) / 100)) / 100) * 100) }))}
                >
                  Calcular precio final
                </Button>
              </div>
            )}
            <TextField name="precio" label="Precio final por botella (MXN)" inputMode="decimal" value={v.precio} onChange={set("precio")} required error={e.precio} hint="Lo que paga el cliente por la botella. El envío se cobra aparte, por selección." />
            {margen && (
              <div className={styles.margin} data-bajo={margenBajo || undefined}>
                <p>
                  <span>Margen de Viviendo Vino</span>
                  <strong>
                    {pesos(margen.centavos)} · {(margen.bps / 100).toFixed(1)} %
                  </strong>
                </p>
                <p>
                  <span>Mercado Pago (estimado, por botella)</span>
                  <span>−{pesos(mpBotella)}</span>
                </p>
                <p>
                  <span>Margen neto estimado</span>
                  <strong>{pesos(margen.centavos - mpBotella)}</strong>
                </p>
                {margenBajo && minimo && (
                  <p className={styles.marginWarn}>
                    Queda por debajo del margen mínimo ({margenMinimoBps / 100} %). El precio final mínimo es {pesos(minimo)}.{" "}
                    <button type="button" className={styles.linkBtn} onClick={() => setV((o) => ({ ...o, precio: centavosATexto(minimo) }))}>
                      Usar {pesos(minimo)}
                    </button>
                  </p>
                )}
              </div>
            )}
            {margenBajo && (
              <Checkbox
                name="confirmar_margen"
                label="Confirmo este precio con margen bajo"
                hint="Queda registrado en la Auditoría."
                checked={confirmarMargen}
                onChange={(ev) => setConfirmarMargen(ev.target.checked)}
              />
            )}
            {precioNuevo && (
              <div className={styles.preview}>
                <span>Así se ve en la tienda</span>
                <Price cents={precioNuevo} compareCents={precioAntes} size="md" />
                {descuento !== null && precioAntes && <small>Descuento de {descuento} %: el cliente ahorra {pesos(precioAntes - precioNuevo)} por botella.</small>}
              </div>
            )}
            {precioNuevo && (
              <p className={styles.small}>
                6 botellas de este vino: <strong>{pesos(precioNuevo * 6)}</strong>
              </p>
            )}
            {cambioPrecio && (
              <Notice kind="aviso">
                Antes {pesos(vino.precioCentavos!)}. {vino.kits.length ? `También cambia el total de ${vino.kits.join(", ")}.` : ""} Las personas que ya tienen este vino en su carrito verán el precio nuevo.
              </Notice>
            )}
          </section>

          <section className={styles.card}>
            <h3>Foto</h3>
            <div className={styles.photo}>
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- vista previa local o del almacenamiento
                <img src={preview} alt="Vista previa de la foto" width={FOTO_W} height={FOTO_H} />
              ) : (
                <span>Sin foto: la tienda muestra la silueta de la botella.</span>
              )}
            </div>
            <label className={styles.file}>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  setFotoError(null);
                  if (!f) return;
                  setPreparando(true);
                  try {
                    const lista = await recortarFoto(f, FOTO_W, FOTO_H);
                    setFoto(lista);
                    setPreview(URL.createObjectURL(lista));
                  } catch {
                    setFotoError("No pudimos leer esa imagen. Prueba con un JPG o PNG.");
                  } finally {
                    setPreparando(false);
                  }
                }}
              />
              <span>{preparando ? "Preparando foto…" : preview ? "Cambiar foto" : "Subir foto"}</span>
            </label>
            <p className={styles.small}>Vertical, botella al centro. La recortamos a 880 × 1184 como las demás.</p>
            {(fotoError || e.foto) && <p className={styles.err}>{fotoError ?? e.foto}</p>}
            {foto && <p className={styles.small}>La foto nueva se guarda al guardar los cambios.</p>}
          </section>

          {audio}
          {vino.id && <EliminarVino id={vino.id} nombre={vino.nombre_oficial} vendido={vendido} enKits={vino.kits} />}
        </aside>
      </div>

      <div className={styles.saveBar}>
        <Button type="submit" size="lg" loading={saving} disabled={preparando}>
          {nuevo ? "Agregar vino" : "Guardar cambios"}
        </Button>
        <Link href="/admin/catalogo/vinos" className={styles.cancel}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}

/** Perfil de sabor: con él, el vino entra al Quiz IA y a las sugerencias de Wine Scan. Opcional. */
function PerfilSabor({ perfil, tipo, errores }: { perfil: PerfilInput; tipo: string; errores: Record<string, string> }) {
  const [p, setP] = useState(perfil);
  const ejes = EJES_PERFIL.filter((k) => k !== "tanino" || tipo === "tinto");
  const marcar = (campo: "aromas" | "ocasiones" | "platos", id: string, on: boolean) =>
    setP((o) => ({ ...o, [campo]: on ? [...o[campo], id] : o[campo].filter((x) => x !== id) }));
  const grupo = (campo: "aromas" | "ocasiones" | "platos", titulo: string, vocab: Record<string, string>) => (
    <fieldset className={styles.checks}>
      <legend>{titulo}</legend>
      <div className={styles.checksGrid}>
        {Object.entries(vocab).map(([id, label]) => (
          <Checkbox key={id} name={`perfil_${campo}`} value={id} label={label} checked={p[campo].includes(id)} onChange={(ev) => marcar(campo, id, ev.target.checked)} />
        ))}
      </div>
      {errores[`perfil_${campo}`] && <small className={styles.err}>{errores[`perfil_${campo}`]}</small>}
    </fieldset>
  );
  return (
    <section className={styles.card} aria-labelledby="perfil-sabor">
      <h3 id="perfil-sabor">Perfil de sabor</h3>
      <p className={styles.small}>
        Opcional. Con él, este vino aparece en las recomendaciones del Quiz IA y de Wine Scan. Usa la ficha técnica del productor; si no estás seguro de un dato, mejor
        déjalo pendiente.
      </p>
      <div className={styles.twoCols}>
        {ejes.map((k) => (
          <Select
            key={k}
            name={`perfil_${k}`}
            label={NOMBRE_EJE[k]}
            value={p[k]}
            onChange={(x) => setP((o) => ({ ...o, [k]: x }))}
            placeholder="Elige"
            error={errores[`perfil_${k}`]}
            options={NIVELES_PERFIL[k].map((t, i) => ({ value: String(i), label: t })).filter((o) => o.label)}
          />
        ))}
        <Select name="perfil_rol" label="Papel en una caja" value={p.rol} onChange={(x) => setP((o) => ({ ...o, rol: x }))} placeholder="Elige" error={errores.perfil_rol} options={Object.entries(ROLES).map(([value, label]) => ({ value, label }))} />
      </div>
      {grupo("aromas", "Aromas", AROMAS)}
      {grupo("ocasiones", "Ocasiones", OCASIONES)}
      {grupo("platos", "Va bien con", PLATOS)}
      <TextField name="perfil_pais" label="País" optional value={p.pais} onChange={(ev) => setP((o) => ({ ...o, pais: ev.target.value }))} error={errores.perfil_pais} hint="Wine Scan lo usa para comparar con el vino escaneado." />
      <label className={styles.textarea}>
        <span>
          Frase para Wine Scan <em>(opcional)</em>
        </span>
        <textarea name="perfil_argumento" rows={2} maxLength={400} value={p.argumento} onChange={(ev) => setP((o) => ({ ...o, argumento: ev.target.value }))} />
        <small className={styles.small}>Por qué lo sugerimos, en una frase. Si la dejas vacía se usa la descripción del vino.</small>
        {errores.perfil_argumento && <small className={styles.err}>{errores.perfil_argumento}</small>}
      </label>
    </section>
  );
}

/** Eliminar del catálogo: solo un vino que nunca se vendió y no está en un kit. Si ya se vendió, se oculta. */
function EliminarVino({ id, nombre, vendido, enKits }: { id: string; nombre: string; vendido: boolean; enKits: string[] }) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const bloqueo = vendido
    ? "Ya tiene pedidos: no se puede eliminar sin perder ese historial. Para quitarlo de la tienda, apaga “Mostrar en la tienda”."
    : enKits.length
      ? `Está en ${enKits.join(", ")}. Quítalo de esos kits antes de eliminarlo.`
      : null;
  return (
    <section className={styles.card} aria-labelledby="eliminar-vino">
      <h3 id="eliminar-vino">Eliminar del catálogo</h3>
      {bloqueo ? (
        <p className={styles.small}>{bloqueo}</p>
      ) : confirmando ? (
        <>
          <p className={styles.small}>¿Eliminar “{nombre}”? Se borran el vino, su foto en la tienda, su perfil de sabor y sus movimientos de inventario. No se puede deshacer.</p>
          <div className={styles.inline}>
            <Button
              type="button"
              variant="secondary"
              loading={pending}
              onClick={async () => {
                setPending(true);
                const r = await eliminarVino(id);
                setPending(false);
                if (r.error) return setError(r.error);
                router.replace("/admin/catalogo/vinos");
              }}
            >
              Sí, eliminar
            </Button>
            <button type="button" className={styles.linkBtn} onClick={() => setConfirmando(false)}>
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.small}>Solo para un vino que se cargó por error o que nunca se vendió. Si solo quieres que deje de verse, apaga “Mostrar en la tienda”.</p>
          <button type="button" className={styles.linkBtn} onClick={() => setConfirmando(true)}>
            Eliminar este vino
          </button>
        </>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </section>
  );
}
