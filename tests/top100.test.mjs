import assert from "node:assert/strict";
import test from "node:test";
import { PAISES, SEIS, TOP100 } from "../lib/top100/datos.ts";
import { ORIGEN_TOP100 } from "../lib/top100/meta.ts";
import { activos, filtrar, SIN_FILTROS } from "../lib/top100/filtros.ts";
import { altaRevista, elegirPdf, cambioRevista, llegoPorRevista } from "../lib/top100/suscripcion.ts";
import { estadoEspera, origenLabel } from "../lib/admin/comunidad-format.ts";

test("top100: los datos cuadran con los totales de la revista", () => {
  assert.deepEqual(TOP100.map((v) => v.lugar), Array.from({ length: 100 }, (_, i) => i + 1));
  assert.deepEqual(PAISES.map((p) => [p.pais, p.vinos]), [["España", 39], ["Italia", 30], ["Francia", 15], ["Estados Unidos", 8], ["Argentina", 3], ["México", 3], ["Australia", 1], ["Alemania", 1]]);
  const tipo = (t) => TOP100.filter((v) => v.tipo === t).length;
  assert.deepEqual([tipo("tinto"), tipo("blanco"), tipo("espumoso"), tipo("rosado")], [70, 20, 8, 2]);
  const enTienda = TOP100.filter((v) => v.slug);
  assert.equal(enTienda.length, 19);
  assert.equal(new Set(enTienda.map((v) => v.slug)).size, 19);
  // Vinos de la tienda por capítulo: 2, 9 y 8.
  assert.deepEqual([[11, 30], [31, 60], [61, 100]].map(([a, b]) => enTienda.filter((v) => v.lugar >= a && v.lugar <= b).length), [2, 9, 8]);
});

test("top100: cada vino está completo y ordenado por puntaje", () => {
  TOP100.forEach((v, i) => {
    for (const c of ["nombre", "productor", "pais", "nota", "vaCon"]) assert.ok(v[c]?.trim(), `${v.lugar} sin ${c}`);
    assert.ok(v.puntaje >= 80 && v.puntaje <= 99);
    if (i) assert.ok(v.puntaje <= TOP100[i - 1].puntaje, `orden en ${v.lugar}`);
    if (v.precioPlacer !== null) assert.ok(v.precioPlacer <= 30);
    if (v.calidad && v.precioPlacer && v.recompra) assert.ok(v.calidad <= 50 && v.recompra <= 20);
  });
});

test("top100: solo seis tienen 26 en precio-placer y todos se venden", () => {
  assert.deepEqual(TOP100.filter((v) => v.precioPlacer === 26), SEIS);
  assert.ok(SEIS.every((v) => v.slug));
  assert.deepEqual(TOP100.filter((v) => v.precioPlacer === null).map((v) => v.lugar), [1, 8, 16]);
  assert.ok(TOP100.every((v) => (v.precioPlacer ?? 0) <= 26));
});

test("top100: buscar, filtrar y ordenar", () => {
  const n = (f) => filtrar(TOP100, { ...SIN_FILTROS, ...f }).map((v) => v.lugar);
  assert.deepEqual(n({ texto: "riberá  PINGUS" }), [42]);
  assert.equal(n({ pais: "México" }).length, 3);
  assert.equal(n({ tienda: true }).length, 19);
  assert.deepEqual(n({ tienda: true, tipo: "rosado" }), [59]);
  assert.deepEqual(n({ orden: "precioPlacer" }).slice(0, 7), [51, 56, 57, 61, 66, 67, 17]);
  assert.deepEqual(n({ orden: "precioPlacer" }).slice(-3), [1, 8, 16]);
  assert.equal(n({ orden: "precioPlacer" }).length, 100);
  assert.deepEqual(n({ orden: "puntaje" }), n({}));
  assert.deepEqual(n({ texto: "zzz" }), []);
  assert.equal(activos({ ...SIN_FILTROS, pais: "Italia", tienda: true, texto: "a" }), 2);
});

test("revista: pedir el PDF no es aceptar novedades", () => {
  const t = "2026-12-24T18:00:00Z";
  assert.deepEqual(altaRevista("ana@example.com", false, t), { email: "ana@example.com", source: ORIGEN_TOP100, consent: false, consent_at: null });
  assert.equal(altaRevista("ana@example.com", true, t).consent, true);
  // Ya estaba: sin novedades solo cambia el origen (no toca permiso ni baja).
  assert.deepEqual(cambioRevista(false, t), { source: ORIGEN_TOP100 });
  assert.deepEqual(cambioRevista(true, t), { source: ORIGEN_TOP100, consent: true, consent_at: t, unsubscribed_at: null });
});

test("revista: la lista de espera no pierde a nadie y los nuevos no reciben sus correos", () => {
  const cierre = Date.parse("2026-11-16T23:59:00-06:00");
  assert.equal(llegoPorRevista({ source: ORIGEN_TOP100, created_at: "2026-11-01T00:00:00Z" }, cierre), false);
  assert.equal(llegoPorRevista({ source: ORIGEN_TOP100, created_at: "2026-12-24T18:00:00Z" }, cierre), true);
  assert.equal(llegoPorRevista({ source: null, created_at: "2026-12-24T18:00:00Z" }, cierre), false);
  assert.equal(origenLabel(ORIGEN_TOP100, {}, {}), "Revista · Los 100 de Rafa 2026");
  assert.equal(estadoEspera({ consent: false }), "sin_novedades");
  assert.equal(estadoEspera({ consent: true }), "activa");
});

test("revista: entrega el PDF aunque se haya subido con otro nombre", () => {
  assert.equal(elegirPdf(["otra.pdf", "R.pdf"], "R.pdf"), "R.pdf");
  assert.equal(elegirPdf([".emptyFolderPlaceholder", "f1e7-Revista (1).PDF"], "R.pdf"), "f1e7-Revista (1).PDF");
  assert.equal(elegirPdf([".emptyFolderPlaceholder"], "R.pdf"), null);
});
