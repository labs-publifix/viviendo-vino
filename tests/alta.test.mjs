// Alta de aliados y perfil de sabor de un vino desde el panel (Etapa 3): `npm test`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { listoParaPublicar, pasosAlta, uvasDeTexto, validarPerfil } from "../lib/admin/alta-rules.ts";

const uvas = JSON.parse(readFileSync(new URL("../wine-scan/knowledge/grapes.json", import.meta.url), "utf8")).uvas;
const vacio = { cuerpo: "", acidez: "", tanino: "", dulzor: "", intensidad: "", rol: "", aromas: [], ocasiones: [], platos: [], pais: "", argumento: "" };
const lleno = { ...vacio, cuerpo: "4", acidez: "3", tanino: "4", dulzor: "1", intensidad: "4", rol: "especial", aromas: ["frutas_rojas", "inventado"], ocasiones: ["regalo"], platos: ["carnes_rojas"], pais: "España" };

test("perfil: opcional; si se empieza, se piden todos los datos", () => {
  assert.deepEqual(validarPerfil(vacio, "tinto"), { ok: true, data: null });
  const r = validarPerfil(lleno, "tinto");
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.familias_aromaticas, ["frutas_rojas"], "solo el vocabulario del quiz");
  assert.equal(r.data.tanino, 4);
  const blanco = validarPerfil({ ...lleno, tanino: "" }, "blanco");
  assert.equal(blanco.ok, true);
  assert.equal(blanco.data.tanino, 0, "un blanco no tiene tanino");
  const medio = validarPerfil({ ...vacio, cuerpo: "3" }, "tinto");
  assert.equal(medio.ok, false);
  assert.ok(medio.errors.perfil_acidez && medio.errors.perfil_rol && medio.errors.perfil_aromas);
  assert.equal(validarPerfil({ ...lleno, cuerpo: "7" }, "tinto").ok, false);
});

test("uvas del texto del vino: las más largas primero", () => {
  assert.deepEqual(uvasDeTexto("Cabernet Sauvignon", uvas), ["cabernet-sauvignon"]);
  assert.deepEqual(uvasDeTexto("Tempranillo y Garnacha", uvas).sort(), ["garnacha", "tempranillo"]);
  assert.deepEqual(uvasDeTexto("Albariño", uvas), ["albarino"]);
  assert.deepEqual(uvasDeTexto("", uvas), []);
});

test("listo para publicar: alias, vinos con precio y existencias para un kit", () => {
  const base = { alias: true, presentacion: false, plazo: false, clabe: false, personas: 0, vinos: 2, botellas: 6, conFoto: 0, conPerfil: 0, cpOrigen: true };
  assert.equal(listoParaPublicar(base), true, "lo recomendado no bloquea");
  assert.equal(listoParaPublicar({ ...base, alias: false }), false);
  assert.equal(listoParaPublicar({ ...base, vinos: 0, botellas: 0 }), false);
  assert.equal(listoParaPublicar({ ...base, botellas: 1 }), true, "desde 1 botella");
  assert.equal(listoParaPublicar({ ...base, botellas: 0 }), false);
  assert.equal(listoParaPublicar({ ...base, cpOrigen: false }), false);
  assert.equal(pasosAlta(base).filter((p) => !p.requerido).length, 6);
});
