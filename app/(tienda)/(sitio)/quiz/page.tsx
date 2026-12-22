import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/app/_ui/JsonLd";
import { storeEnabled } from "@/lib/catalog/enabled";
import { aplicacion, grafo, migas } from "@/lib/jsonld";
import { seo } from "@/lib/seo";
import { QuizPlan } from "./QuizPlan";

// Quiz IA (/quiz): el plan de la persona → qué vino llevar, desde 1 botella. Es la misma experiencia del hero de la
// portada; esta página la usan el menú, el blog, los correos y los enlaces compartidos.

const DESCRIPCION = "Dinos qué plan tienes y qué habrá en la mesa. En cinco toques te decimos qué botella llevar, con su precio y dos opciones más.";

export const metadata: Metadata = seo({
  titulo: "Quiz IA: ¿qué vino va con tu plan? · Viviendo Vino",
  descripcion: DESCRIPCION,
  ruta: "/quiz",
  tituloSocial: "¿Qué vino va con tu plan? · Viviendo Vino",
  descripcionSocial: "Cinco toques y te decimos qué botella llevar, desde 1.",
});

export default function QuizPage() {
  if (!storeEnabled()) notFound();
  return (
    <>
      <JsonLd data={grafo(aplicacion({ nombre: "Quiz IA de Viviendo Vino", ruta: "/quiz", descripcion: DESCRIPCION }), migas([["Inicio", "/"], ["Quiz IA", "/quiz"]]))} />
      <QuizPlan origen="quiz" />
    </>
  );
}
