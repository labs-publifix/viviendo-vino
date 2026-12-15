import { test } from "node:test";
import assert from "node:assert/strict";
import { resumirVoz } from "../lib/admin/voz-rules.ts";
import { hitosDe } from "../lib/audio/medicion.ts";

const ev = (escucha, tipo, extra = {}) => ({ escucha_id: escucha, oyente_id: extra.oyente ?? "o1", producto_slug: extra.vino ?? "amarone", tipo, origen: extra.origen ?? null, created_at: "2026-12-16T18:00:00Z" });

test("resume escuchas, oyentes, hitos y carrito", () => {
  const r = resumirVoz(
    [
      ev("a", "inicio", { origen: "tarjeta" }), ev("a", "p25"), ev("a", "p50"), ev("a", "p75"), ev("a", "completo"), ev("a", "carrito"),
      ev("b", "inicio", { origen: "ficha" }), ev("b", "p25"),
      ev("c", "inicio", { origen: "tarjeta", oyente: "o2", vino: "soave" }),
      // Sin inicio en el periodo: no cuenta.
      ev("d", "completo"),
    ],
    new Map([["amarone", "Amarone"], ["soave", "Soave"]]),
  );
  assert.equal(r.escuchas, 3);
  assert.equal(r.oyentes, 2);
  assert.equal(r.mitad, 1);
  assert.equal(r.completas, 1);
  assert.equal(r.carrito, 1);
  assert.deepEqual(r.embudo.map((x) => x.value), [3, 2, 1, 1, 1]);
  assert.deepEqual(r.origenes.map((x) => [x.key, x.value]), [["tarjeta", 2], ["ficha", 1]]);
  assert.deepEqual(r.vinos.map((v) => [v.nombre, v.escuchas, v.completas, v.carrito]), [["Amarone", 2, 1, 1], ["Soave", 1, 0, 0]]);
});

test("un hito implica los anteriores aunque se haya perdido el aviso", () => {
  const r = resumirVoz([ev("a", "inicio"), ev("a", "completo")], new Map());
  assert.deepEqual(r.embudo.map((x) => x.value), [1, 1, 1, 1, 1]);
});

test("hitos por parte escuchada", () => {
  assert.deepEqual(hitosDe(0.1), []);
  assert.deepEqual(hitosDe(0.5), ["p25", "p50"]);
  assert.deepEqual(hitosDe(0.96), ["p25", "p50", "p75", "completo"]);
});
