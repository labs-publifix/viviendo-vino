// Entrega estimada: 3 a 7 días hábiles, sin fines de semana ni festivos oficiales, con la hora de México. `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { esFestivo, sumarHabiles, textoEntrega } from "../lib/envio/entrega.ts";

test("salta fines de semana, Navidad y Año Nuevo", () => {
  assert.equal(textoEntrega(new Date("2026-12-22T18:00:00Z")), "entre el 28 de diciembre y el 4 de enero");
  assert.equal(textoEntrega(new Date("2027-01-05T18:00:00Z")), "entre el 8 y el 14 de enero");
});

test("comprar en sábado, domingo o el viernes cuenta desde el lunes", () => {
  for (const d of ["15", "16", "17"]) assert.equal(textoEntrega(new Date(`2027-01-${d}T18:00:00Z`)), "entre el 20 y el 26 de enero");
});

test("el día es el de México, no el del servidor", () => {
  assert.equal(textoEntrega(new Date("2027-01-06T05:30:00Z")), textoEntrega(new Date("2027-01-05T18:00:00Z")));
});

test("festivos oficiales móviles", () => {
  assert.ok(esFestivo({ y: 2027, m: 2, d: 1 }) && esFestivo({ y: 2027, m: 3, d: 15 }) && esFestivo({ y: 2027, m: 11, d: 15 }));
  assert.ok(esFestivo({ y: 2030, m: 10, d: 1 }) && !esFestivo({ y: 2027, m: 10, d: 1 }) && !esFestivo({ y: 2027, m: 2, d: 5 }));
  assert.deepEqual(sumarHabiles({ y: 2027, m: 3, d: 12 }, 1), { y: 2027, m: 3, d: 16 });
});
