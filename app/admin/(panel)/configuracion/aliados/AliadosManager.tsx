"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/app/_ui/Button";
import { Icon } from "@/app/_ui/Icon";
import type { PasoAlta } from "@/lib/admin/alta-rules";
import { TextArea, TextField } from "@/app/_ui/Field";
import { Notice } from "@/app/_ui/Notice";
import { darDeBajaAliado, eliminarAliado, guardarAliado, pausarAliado, type AliadoState } from "./actions";
import styles from "../config.module.css";

export type AliadoRow = {
  id: string;
  nombre: string;
  nombre_publico: string;
  descripcion_publica: string;
  ciudad: string;
  estado: string;
  codigo_postal_origen: string;
  margen_minimo: string;
  activo: boolean;
  vinos: number;
  personas: number;
  plazo_dias: string;
  plazo_texto: string;
  razon_social: string;
  rfc: string;
  contacto_nombre: string;
  contacto_telefono: string;
  contacto_email: string;
  clabe: string;
  notas: string;
  /** Lo que tiene y lo que le falta para venderse (los requeridos impiden publicarlo). */
  pasos: PasoAlta[];
  listo: boolean;
  /** Dado de baja (deja de vender; su historial se conserva). */
  baja: boolean;
  /** Tiene pedidos o transferencias: no se puede eliminar, solo dar de baja. */
  vendio: boolean;
};
type Baja = "suspender" | "baja" | "eliminar";
type Campos = Omit<AliadoRow, "id" | "activo" | "vinos" | "personas" | "pasos" | "listo" | "baja" | "vendio">;
const VACIO: Campos = { nombre: "", nombre_publico: "", descripcion_publica: "", ciudad: "", estado: "", codigo_postal_origen: "", margen_minimo: "15", plazo_dias: "", plazo_texto: "", razon_social: "", rfc: "", contacto_nombre: "", contacto_telefono: "", contacto_email: "", clabe: "", notas: "" };

export function AliadosManager({ aliados }: { aliados: AliadoRow[] }) {
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<{ id: string; tipo: Baja } | null>(null);
  const [aviso, setAviso] = useState<{ ok?: boolean; message?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className={styles.stack}>
      <div className={styles.listHead}>
        <p className={styles.hint}>Cada aliado es una empresa que vende en la tienda como una selección. Un aliado nuevo no se ve hasta que lo publicas: primero carga sus vinos en Catálogo e invita a su gente en Equipo.</p>
        {!nuevo && (
          <Button type="button" onClick={() => (setNuevo(true), setEditando(null), setAviso(null))}>
            Agregar aliado
          </Button>
        )}
      </div>
      {aviso && (aviso.message || aviso.error) && <Notice kind={aviso.error ? "error" : "ok"}>{aviso.error ?? aviso.message}</Notice>}
      {nuevo && (
        <section className={`${styles.section} ${styles.sectionStrong}`}>
          <AliadoForm onDone={(m) => (setNuevo(false), setAviso({ ok: true, message: m }))} onCancel={() => setNuevo(false)} />
        </section>
      )}
      <ul className={styles.members}>
        {aliados.map((a) =>
          editando === a.id ? (
            <li key={a.id} className={`${styles.member} ${styles.memberEditing}`}>
              <AliadoForm aliado={a} onDone={(m) => (setEditando(null), setAviso({ ok: true, message: m }))} onCancel={() => setEditando(null)} />
            </li>
          ) : (
            <li key={a.id} className={`${styles.member} ${a.activo ? "" : styles.memberOff}`}>
              <span className={styles.avatar} aria-hidden="true">
                {a.nombre.slice(0, 2).toUpperCase()}
              </span>
              <div className={styles.memberBody}>
                <p className={styles.memberName}>{a.nombre}</p>
                <p className={styles.memberMail}>
                  {a.nombre_publico ? `En la tienda: ${a.nombre_publico}` : "Sin nombre para la tienda"} · {[a.ciudad, a.estado].filter(Boolean).join(", ") || "Sin ubicación"}
                </p>
                <p className={styles.memberMeta}>
                  <span className={styles.badge} data-estado={a.activo ? "activo" : "sin-acceso"}>
                    <span className={styles.dot} aria-hidden="true" />
                    {a.activo ? "En la tienda" : a.baja ? "Dado de baja" : a.vendio ? "Suspendido" : "No se ve en la tienda"}
                  </span>
                  <span>Margen mínimo {a.margen_minimo} %</span>
                  <span>
                    {a.vinos} {a.vinos === 1 ? "vino" : "vinos"} en la tienda
                  </span>
                  <span>
                    {a.personas} {a.personas === 1 ? "persona" : "personas"} en el panel
                  </span>
                </p>
              </div>
              <div className={styles.memberActions}>
                {confirmando?.id === a.id ? (
                  <Confirmar
                    aliado={a}
                    tipo={confirmando.tipo}
                    pending={pending}
                    onCancel={() => setConfirmando(null)}
                    onOk={(texto) => {
                      const tipo = confirmando.tipo;
                      setConfirmando(null);
                      start(async () =>
                        setAviso(tipo === "suspender" ? await pausarAliado(a.id, false) : tipo === "baja" ? await darDeBajaAliado(a.id) : await eliminarAliado(a.id, texto)),
                      );
                    }}
                  />
                ) : (
                  <>
                    <button type="button" className={styles.textBtn} disabled={pending} onClick={() => (setEditando(a.id), setNuevo(false), setAviso(null))}>
                      Editar<span className="vv-sr-only"> {a.nombre}</span>
                    </button>
                    {a.activo ? (
                      <button type="button" className={styles.textBtn} disabled={pending} onClick={() => setConfirmando({ id: a.id, tipo: "suspender" })}>
                        Suspender<span className="vv-sr-only"> {a.nombre}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.textBtn}
                        disabled={pending || (!a.listo && !a.baja)}
                        title={a.listo || a.baja ? undefined : "Le falta lo necesario para vender (ver la lista)."}
                        onClick={() => start(async () => setAviso(await pausarAliado(a.id, true)))}
                      >
                        {a.baja || a.vendio ? "Reactivar" : "Publicar en la tienda"}
                        <span className="vv-sr-only"> {a.nombre}</span>
                      </button>
                    )}
                    {!a.baja && a.vendio && (
                      <button type="button" className={`${styles.textBtn} ${styles.textDanger}`} disabled={pending} onClick={() => setConfirmando({ id: a.id, tipo: "baja" })}>
                        Dar de baja<span className="vv-sr-only"> {a.nombre}</span>
                      </button>
                    )}
                    {!a.vendio && (
                      <button type="button" className={`${styles.textBtn} ${styles.textDanger}`} disabled={pending} onClick={() => setConfirmando({ id: a.id, tipo: "eliminar" })}>
                        Eliminar<span className="vv-sr-only"> {a.nombre}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
              {!a.baja && (!a.activo || a.pasos.some((p) => !p.ok)) && <Pasos aliado={a} />}
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

function AliadoForm({ aliado, onDone, onCancel }: { aliado?: AliadoRow; onDone: (message: string) => void; onCancel: () => void }) {
  // Controlados: si el servidor regresa un error, lo escrito se conserva.
  const [v, setV] = useState<Campos>(aliado ?? VACIO);
  const [state, action, saving] = useActionState<AliadoState, FormData>(async (prev, form) => {
    const r = await guardarAliado(prev, form);
    if (r.ok) onDone(r.message ?? "Listo.");
    return r;
  }, {});
  const e = state.errors ?? {};
  const f = (k: keyof Campos) => ({ name: k, value: v[k], onChange: (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: ev.target.value })), error: e[k] });
  const tienda = v.nombre_publico.trim() || "Selección Viviendo Vino";

  return (
    <form action={action} className={styles.form} noValidate>
      <h3 className={styles.formTitle}>{aliado ? `Editar ${aliado.nombre}` : "Agregar aliado"}</h3>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {aliado && <input type="hidden" name="id" value={aliado.id} />}

      <fieldset className={styles.group}>
        <legend>Empresa</legend>
        <TextField label="Nombre de la empresa" autoComplete="organization" required autoFocus {...f("nombre")} />
        <div className={styles.twoCols}>
          <TextField label="Ciudad" optional autoComplete="address-level2" {...f("ciudad")} />
          <TextField label="Estado" optional autoComplete="address-level1" {...f("estado")} />
        </div>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>En la tienda</legend>
        <p className={styles.hint}>El cliente nunca ve el nombre de la empresa: ve este nombre, como una selección. Puede mezclar vinos de varias selecciones; cada una le llega en su propio envío.</p>
        <TextField label="Nombre en la tienda" required maxLength={80} hint="Por ejemplo: “La Selezione”. Sin el nombre de la empresa." {...f("nombre_publico")} />
        <TextArea label="Presentación" optional rows={3} maxLength={600} hint={`Una o dos frases sobre la selección. Se ve en la portada junto a “${tienda}”.`} {...f("descripcion_publica")} />
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Condiciones</legend>
        <div className={styles.twoCols}>
          <TextField
            label="Margen mínimo de Viviendo Vino (%)"
            inputMode="decimal"
            required
            hint="Sobre el precio final de cada botella. El aliado recibe íntegro su precio acordado; de este margen sale la comisión de Mercado Pago. Recomendado: 15."
            {...f("margen_minimo")}
          />
          <TextField label="Días para preparar un pedido" optional inputMode="numeric" {...f("plazo_dias")} />
        </div>
        <div className={styles.twoCols}>
          <TextField label="Código postal de origen" required inputMode="numeric" maxLength={5} hint="De donde salen sus envíos. No se muestra en la tienda." {...f("codigo_postal_origen")} />
          <TextField label="Texto de entrega" optional hint="Por ejemplo: “Sale en 2 días hábiles desde Córdoba, Veracruz”." {...f("plazo_texto")} />
        </div>
        <p className={styles.hint}>Los precios acordados de cada vino (netos, con IVA, sin envío) se capturan en Catálogo. El aliado compra las guías y pone el empaque; Viviendo Vino le paga el envío que cobra al cliente o, si fue gratis, el apoyo de Configuración › Envíos.</p>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Datos privados</legend>
        <p className={styles.hint}>Solo los ve un administrador. Sirven para facturas y transferencias.</p>
        <div className={styles.twoCols}>
          <TextField label="Razón social" optional {...f("razon_social")} />
          <TextField label="RFC" optional autoCapitalize="characters" {...f("rfc")} />
          <TextField label="Nombre de contacto" optional {...f("contacto_nombre")} />
          <TextField label="Teléfono de contacto" optional type="tel" inputMode="tel" {...f("contacto_telefono")} />
          <TextField label="Correo de contacto" optional type="email" inputMode="email" {...f("contacto_email")} />
          <TextField label="CLABE para transferencias" optional inputMode="numeric" maxLength={18} hint="18 dígitos." {...f("clabe")} />
        </div>
        <TextField label="Notas" optional {...f("notas")} />
      </fieldset>

      <div className={styles.actions}>
        <Button type="submit" loading={saving}>
          {aliado ? "Guardar cambios" : "Agregar aliado"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** Lista de alta: lo necesario para publicar (si falta, no se puede) y lo recomendado. */
function Pasos({ aliado }: { aliado: AliadoRow }) {
  const faltan = aliado.pasos.filter((p) => !p.ok);
  const contenido = (
    <ul className={styles.pasos}>
      {aliado.pasos.map((p) => (
        <li key={p.texto} data-ok={p.ok} data-requerido={p.requerido}>
          <span className={styles.pasoIcono} aria-hidden="true">
            {p.ok ? <Icon name="check" size={14} /> : null}
          </span>
          <span>
            {p.texto}
            <span className="vv-sr-only">{p.ok ? ": listo" : ": falta"}</span>
            {!p.ok && <span className={styles.pasoNota}>{p.requerido ? " · necesario para publicar" : " · recomendado"}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
  if (aliado.activo) {
    // Ya vende: solo lo recomendado que falta, plegado.
    return (
      <details className={styles.alta}>
        <summary>
          Recomendado para {aliado.nombre_publico || aliado.nombre}: {faltan.length} {faltan.length === 1 ? "pendiente" : "pendientes"}
        </summary>
        {contenido}
      </details>
    );
  }
  return (
    <div className={styles.alta}>
      <p className={styles.altaTitulo}>{aliado.listo ? "Listo para publicarse en la tienda." : "Para publicarlo en la tienda:"}</p>
      {contenido}
    </div>
  );
}

const CONFIRMAR: Record<Baja, { titulo: (a: AliadoRow) => string; boton: string }> = {
  suspender: {
    titulo: (a) => `¿Suspender a ${a.nombre}? Sus ${a.vinos} vinos y sus kits dejan de verse en la tienda hasta que lo reactives. Su gente sigue entrando al panel.`,
    boton: "Sí, suspender",
  },
  baja: {
    titulo: (a) =>
      `¿Dar de baja a ${a.nombre}? Sale de la tienda, sus vinos y kits se ocultan y sus ${a.personas} ${a.personas === 1 ? "persona pierde" : "personas pierden"} el acceso al panel. Sus pedidos, pagos y transferencias se conservan. Si después lo reactivas, sus vinos y kits vuelven a mostrarse.`,
    boton: "Sí, dar de baja",
  },
  eliminar: {
    titulo: (a) => `Eliminar a ${a.nombre} borra para siempre sus ${a.vinos} vinos, sus kits, sus datos y a su gente del panel. No se puede deshacer.`,
    boton: "Eliminar para siempre",
  },
};

function Confirmar({ aliado, tipo, pending, onOk, onCancel }: { aliado: AliadoRow; tipo: Baja; pending: boolean; onOk: (texto: string) => void; onCancel: () => void }) {
  const [texto, setTexto] = useState("");
  const c = CONFIRMAR[tipo];
  const listo = tipo !== "eliminar" || texto.trim().toLowerCase() === aliado.nombre.trim().toLowerCase();
  return (
    <div className={styles.confirm} role="group" aria-label={`Confirmar: ${c.boton.toLowerCase()} ${aliado.nombre}`}>
      <span>{c.titulo(aliado)}</span>
      {tipo === "eliminar" && <TextField label={`Escribe “${aliado.nombre}” para confirmar`} value={texto} onChange={(ev) => setTexto(ev.target.value)} autoFocus autoComplete="off" />}
      <button type="button" className={styles.danger} disabled={pending || !listo} onClick={() => onOk(texto)}>
        {c.boton}
      </button>
      <button type="button" className={styles.textBtn} onClick={onCancel} autoFocus={tipo !== "eliminar"}>
        Cancelar
      </button>
    </div>
  );
}
