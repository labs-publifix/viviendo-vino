// Datos del Quiz IA: perfiles de sabor, textos prearmados y guías en PDF. Las reglas de recomendación están en
// quiz-plan.test.mjs. `npm test`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { assignProfile } from "../lib/quiz/engine.ts";
import { catalogo, perfiles, products, profiles, textos, vinosQuiz } from "./quiz-fixture.mjs";

const cat = catalogo();

test("los datos del quiz cubren los 19 vinos de catalog-profiles.json y todos existen en la tienda", () => {
  const slugs = new Set(products.map((p) => p.slug));
  assert.equal(profiles.length, 19);
  for (const p of profiles) {
    assert.ok(vinosQuiz[p.slug], `${p.slug} en quiz/config/vinos.json`);
    assert.ok(slugs.has(p.slug), `${p.slug} existe en productos`);
    assert.ok(textos.vinos[p.slug]?.motivo && textos.vinos[p.slug]?.reto, `${p.slug} con textos prearmados`);
  }
  assert.equal(Object.keys(vinosQuiz).length, 19);
  assert.equal(cat.wines.length, 19);
});

test("un vino que no existe en Supabase no entra al catálogo del quiz", async () => {
  const { mergeCatalog } = await import("../lib/quiz/merge.ts");
  const { catalog, missing } = mergeCatalog(profiles, vinosQuiz, products.filter((p) => p.slug !== "langhe-nebbiolo"), []);
  assert.deepEqual(missing, ["langhe-nebbiolo"]);
  assert.equal(catalog.wines.length, 18);
});

test("las 6 guías en PDF por perfil existen", () => {
  for (const p of perfiles) assert.ok(existsSync(new URL(`../public/guias/${p.guia}.pdf`, import.meta.url)), p.guia);
});

test("los 6 perfiles están completos y cada uno es el más cercano a su propio vector", () => {
  assert.equal(perfiles.length, 6);
  for (const p of perfiles) {
    assert.ok(p.nombre && p.frase && p.frase_regalo && p.guia, p.id);
    assert.equal(assignProfile(p.vector, [p.familia], p.aromas, perfiles).id, p.id);
  }
});
