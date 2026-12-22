import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { storeEnabled } from "@/lib/catalog/enabled";
import { getQuizCatalog } from "@/lib/quiz/catalog";
import { buildResult } from "@/lib/quiz/result";
import { resultadoDe } from "@/lib/quiz/plan-server";
import { getSesionPlan, getStoredSession, isQuizId } from "@/lib/quiz/store";
import { SITE_URL } from "@/lib/site";
import { Resultado } from "../../Resultado";
import { ResultAnterior } from "../../ResultAnterior";
import styles from "../../quiz.module.css";

// Enlace compartible de un resultado (/quiz/r/<id>): perfil y vinos, con vista previa propia de cada perfil
// (/quiz/og/<perfil>). No se indexa: es el resultado de una persona. ?origen= mide de dónde llegan las visitas.

const PLACEHOLDER = "00000000-0000-4000-8000-000000000000";

export async function generateStaticParams() {
  // Al menos un parámetro (Cache Components); los resultados reales se generan al pedirlos.
  return [{ id: PLACEHOLDER }];
}

async function load(id: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("quiz-result");
  if (!storeEnabled() || !isQuizId(id) || id === PLACEHOLDER) return null;
  const plan = await getSesionPlan(id);
  if (plan) {
    const result = await resultadoDe(plan);
    return result ? { tipo: "plan" as const, result, perfil: { id: result.perfil.id, nombre: result.perfil.nombre, frase: result.perfil.frase } } : null;
  }
  const session = await getStoredSession(id);
  if (!session) return null;
  const store = await getQuizCatalog();
  const result = buildResult(session, store.info, store.groups, store.presets);
  return { tipo: "caja" as const, result, perfil: { id: result.perfil.id, nombre: result.perfil.nombre, frase: result.perfil.fraseCorta } };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = await load((await params).id);
  if (!r) return { title: "Quiz IA · Viviendo Vino", robots: { index: false } };
  const title = `Soy ${r.perfil.nombre} · Viviendo Vino`;
  const image = `${SITE_URL}/quiz/og/${r.perfil.id}`;
  return {
    title,
    description: `${r.perfil.frase} ¿Y tú? Descubre qué vino va con tu plan.`,
    robots: { index: false, follow: true },
    openGraph: { title, description: r.perfil.frase, images: [{ url: image, width: 1200, height: 630 }], locale: "es_MX", type: "website" },
    twitter: { card: "summary_large_image", title, description: r.perfil.frase, images: [image] },
  };
}

// Dentro de <Suspense>: al renovarse la marquesina (caché del marco) la página se regenera sin conocer el id,
// y leer params fuera de un límite de Suspense hacía que respondiera 500.
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <SharedResult params={params} />
    </Suspense>
  );
}

async function SharedResult({ params }: { params: Promise<{ id: string }> }) {
  const r = await load((await params).id);
  if (!r) notFound();
  if (r.tipo === "plan") return <Resultado result={r.result} compartible modo="compartido" />;
  return (
    <div className={styles.page}>
      <ResultAnterior result={r.result} />
    </div>
  );
}
