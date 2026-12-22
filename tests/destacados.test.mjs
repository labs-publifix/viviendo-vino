// Vinos destacados de la portada. `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { vinosDestacados } from "../lib/catalog/destacados.ts";

const v = (slug, category, extra = {}) => ({ slug, category, available: true, featured: false, ...extra });
const cat = [v("t1", "t"), v("t2", "t"), v("b1", "b"), v("b2", "b"), v("e1", "e"), v("t3", "t")];
const slugs = (w) => vinosDestacados(w).map((x) => x.slug);
const marcar = (...s) => cat.map((w) => ({ ...w, featured: s.includes(w.slug) }));

test("los marcados van primero y con menos de 4 se completa la fila, sin repetir", () => {
  assert.deepEqual(slugs(marcar("e1")), ["e1", "t1", "b1", "t2"]);
});
test("con 4 o más marcados salen solo esos", () => {
  assert.deepEqual(slugs(marcar("t2", "b2", "e1", "t3")), ["t2", "b2", "e1", "t3"]);
});
test("sin marcados, variedad por tipo; un agotado nunca sale aunque esté marcado", () => {
  assert.deepEqual(slugs(cat).slice(0, 3), ["t1", "b1", "e1"]);
  assert.ok(!slugs(marcar("e1").map((w) => (w.slug === "e1" ? { ...w, available: false } : w))).includes("e1"));
});
