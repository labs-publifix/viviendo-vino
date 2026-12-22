// Configuración editable del Quiz IA (quiz/config/*.json), tipada. Las preguntas viven en plan.ts.

import perfilesJson from "@/quiz/config/perfiles.json";
import textosJson from "@/quiz/config/textos.json";
import type { Familia, PerfilConfig } from "./engine";

export type Perfil = PerfilConfig & { frase: string; frase_regalo: string; descripcion: string; guia: string };

export const PERFILES = perfilesJson.perfiles as unknown as Perfil[];
export const TEXTOS = textosJson as unknown as {
  /** Porqué de cada vino sin IA. `reto`: cuando se propone para salir de lo conocido. */
  vinos: Record<string, { motivo: string; reto: string }>;
  // Solo para resultados de la versión anterior (caja de 6).
  roles: Record<"zona" | "cerca" | "reto", string>;
  invitacion_reto: string;
  avisos: Record<string, string>;
  familias: Record<Familia, string>;
};

export const perfilById = (id: string) => PERFILES.find((p) => p.id === id);
export const PERFIL_IDS = PERFILES.map((p) => p.id);
