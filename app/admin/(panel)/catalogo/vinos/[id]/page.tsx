import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BottlePlaceholder } from "@/app/_ui/BottlePlaceholder";
import { Icon } from "@/app/_ui/Icon";
import { perfilDeFila } from "@/lib/admin/alta-rules";
import { getCatalogoPanel, getMovimientos } from "@/lib/admin/catalogo";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin/session";
import { puedeAjustarInventario } from "@/lib/inventario/rules";
import styles from "../../catalogo.module.css";
import { InventarioPanel } from "../InventarioPanel";
import { VinoForm } from "../VinoForm";
import { AudioRafa } from "../AudioRafa";
import { audioDeFila } from "@/lib/audio/rules";

export const metadata: Metadata = { title: "Vino · Catálogo" };

// Ficha de un vino. Admin: todo el formulario con el inventario al lado. Aliado (solo sus vinos) y atención: el
// inventario; el aliado lo puede cambiar, atención solo lo consulta.
export default async function Page({ params }: PageProps<"/admin/catalogo/vinos/[id]">) {
  const user = await requireAdmin(["admin", "aliado", "atencion"]);
  const { id } = await params;
  const { vinos, categorias, aliados } = await getCatalogoPanel(user);
  const w = vinos.find((x) => x.id === id);
  if (!w) notFound();
  const movimientos = await getMovimientos(w.id);
  const inventario = (
    <InventarioPanel
      id={w.id}
      nombre={w.nombre}
      existencias={w.existencias}
      apartadas={w.apartadas}
      editable={puedeAjustarInventario(user, { aliadoId: w.aliadoId })}
      movimientos={movimientos}
    />
  );

  if (user.rol !== "admin") {
    return (
      <div className={styles.form}>
        <div className={styles.formHead}>
          <Link href="/admin/catalogo/vinos" className={styles.back}>
            <Icon name="arrow" size={16} /> Vinos
          </Link>
          <h2 className={styles.formTitle}>{w.nombre}</h2>
          <p className={styles.hint}>
            {w.productor}
            {user.rol !== "aliado" ? ` · Aliado: ${w.aliado}` : ""}
          </p>
        </div>
        <div className={styles.fichaGrid}>
          <span className={styles.fichaFoto} aria-hidden="true">
            {w.imagen ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto del catálogo
              <img src={w.imagen} alt="" width={220} height={296} />
            ) : (
              <BottlePlaceholder kind={w.tipo === "espumoso" ? "sparkling" : "still"} label="" />
            )}
          </span>
          {inventario}
        </div>
      </div>
    );
  }

  return (
    <VinoForm
      key={w.id}
      vino={{
        id: w.id,
        slug: w.slug,
        aliadoId: w.aliadoId,
        nombre_oficial: w.nombre,
        productor: w.productor,
        categoria_slug: w.categoriaSlug,
        tipo: w.tipo,
        uva: w.uva,
        region: w.region,
        denominacion: w.denominacion,
        anada: w.anada,
        volumen_ml: w.volumen,
        grado_alcohol: w.grado,
        precioCentavos: w.precioCentavos,
        precioAntesCentavos: w.precioAntesCentavos,
        precioAliadoCentavos: w.precioAliadoCentavos,
        premio: w.premio,
        puntuacion: w.puntuacion,
        puntuacion_fuente: w.puntuacionFuente,
        descripcion: w.descripcion,
        descripcion_aliado: w.descripcionAliado,
        imagen: w.imagen,
        activo: w.activo,
        destacado: w.destacado,
        kits: w.kits,
        perfil: perfilDeFila((await supabaseAdmin().from("wine_profiles").select("*").eq("slug", w.slug).maybeSingle()).data),
      }}
      categorias={categorias}
      aliados={aliados}
      inventario={inventario}
      otrosDestacados={vinos.filter((x) => x.destacado && x.id !== w.id).length}
      audio={
        <AudioRafa
          id={w.id}
          nombre={w.nombre}
          audio={audioDeFila((await supabaseAdmin().from("productos").select("audio_url, audio_segundos, audio_picos, audio_texto").eq("id", w.id).maybeSingle()).data ?? {})}
        />
      }
      vendido={((await supabaseAdmin().from("pedido_items").select("kit_id", { count: "exact", head: true }).eq("producto_id", w.id)).count ?? 0) > 0}
    />
  );
}
