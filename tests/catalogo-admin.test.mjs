// Catálogo y Aliados en el panel: precios, permisos por rol, validaciones y kits. `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bpsATexto, camposEditables, centavosATexto, clabeValida, comisionABps, pesos, precioACentavos,
  slugify, validarAliado, validarKit, validarVino,
} from "../lib/admin/catalogo-rules.ts";

test("permisos: solo admin toca precios; el aliado solo disponible/agotado de sus vinos", () => {
  assert.equal(camposEditables("admin"), "todo");
  assert.equal(camposEditables("aliado"), "inventario");
  assert.equal(camposEditables("atencion"), "nada");
});

test("dinero: precios y comisión", () => {
  assert.equal(precioACentavos("450"), 45000);
  assert.equal(precioACentavos("$1,435.50"), 143550);
  for (const bad of ["", "0", "-5", "abc", "12.345", "1234567"]) assert.equal(precioACentavos(bad), null, bad);
  assert.equal(centavosATexto(45000), "450");
  assert.equal(centavosATexto(143550), "1435.50");
  assert.equal(pesos(180000), "$1,800");
  assert.equal(comisionABps("10"), 1000);
  assert.equal(comisionABps("12.5%"), 1250);
  assert.equal(comisionABps("101"), null);
  assert.equal(bpsATexto(1250), "12.5");
});

test("slugify y CLABE", () => {
  assert.equal(slugify("Rosé 921 Collevento – Extra Dry"), "rose-921-collevento-extra-dry");
  assert.equal(slugify("Selezione d’Oro"), "selezione-doro");
  assert.equal(clabeValida("002010077777777771"), true);
  assert.equal(clabeValida("002010077777777772"), false);
  assert.equal(clabeValida("12345"), false);
});

const aliadoBase = { nombre: "In Vino Veritas", nombre_publico: "La Selezione", descripcion_publica: "", ciudad: "Córdoba", estado: "Veracruz", margen_minimo: "15", plazo_dias: "2", plazo_texto: "", razon_social: "", rfc: "", contacto_nombre: "", contacto_telefono: "", contacto_email: "", clabe: "", notas: "" };

test("validarAliado", () => {
  const ok = validarAliado(aliadoBase);
  assert.equal(ok.ok, true);
  assert.equal(ok.data.margen_minimo_bps, 1500);
  assert.equal(ok.data.plazo_preparacion_dias, 2);
  assert.equal(ok.data.privados.rfc, null);
  const bad = validarAliado({ ...aliadoBase, nombre: "", nombre_publico: "x", margen_minimo: "x", rfc: "ABC", clabe: "002010077777777772", contacto_email: "no" });
  assert.deepEqual(Object.keys(bad.errors).sort(), ["clabe", "contacto_email", "margen_minimo", "nombre", "nombre_publico", "rfc"]);
  assert.equal(validarAliado({ ...aliadoBase, rfc: "ivv-010203-ab1" }).data.privados.rfc, "IVV010203AB1");
  assert.ok(validarAliado({ ...aliadoBase, nombre_publico: "In Vino Veritas · La Selezione" }).errors.nombre_publico, "el alias no puede llevar el nombre real");
});

const vinoBase = { nombre_oficial: "Soave DOC 2024", productor: "Levorato", categoria_slug: "blancos-rosado", tipo: "blanco", uva: "Garganega", region: "Véneto", denominacion: "DOC", anada: "2024", volumen_ml: "750", grado_alcohol: "12", precio: "450", precio_antes: "", precio_aliado: "300", premio: "", descripcion: "Blanco del Véneto, fresco y floral, para la mesa de todos los días.", descripcion_aliado: "" };
const opciones = { categorias: ["blancos-rosado", "tintos"], margenMinimoBps: 1500 };

test("validarVino", () => {
  const ok = validarVino(vinoBase, opciones);
  assert.equal(ok.ok, true);
  assert.equal(ok.data.precio_centavos, 45000);
  assert.equal(ok.data.premio, null);
  const bad = validarVino({ ...vinoBase, precio: "0", categoria_slug: "otra", tipo: "naranja", anada: "24", descripcion: "corta" }, opciones);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["anada", "categoria_slug", "descripcion", "precio", "tipo"]);
});

test("validarVino: calificación de 1 a 100, opcional, con quién la otorga", () => {
  const con = (puntuacion, puntuacion_fuente = "") => validarVino({ ...vinoBase, puntuacion, puntuacion_fuente }, opciones);
  assert.deepEqual([con("").data.puntuacion, con("").data.puntuacion_fuente], [null, null]);
  assert.deepEqual([con("92", " Guía X ").data.puntuacion, con("92", " Guía X ").data.puntuacion_fuente], [92, "Guía X"]);
  assert.equal(con("100").ok, true);
  for (const malo of ["0", "101", "9.5", "-3", "noventa", "1e2"]) assert.ok(con(malo).errors?.puntuacion, malo);
  assert.ok(con("", "Guía X").errors.puntuacion, "sin puntos no hay fuente");
});

test("validarKit: de 2 a 24 botellas, activas y del aliado del kit (se mezclan libremente)", () => {
  const vinos = [
    { id: "a", activo: true, aliadoId: "x" },
    { id: "b", activo: true, aliadoId: "x" },
    { id: "c", activo: true, aliadoId: "x" },
    { id: "d", activo: false, aliadoId: "x" },
    { id: "e", activo: true, aliadoId: "y" },
  ];
  assert.equal(validarKit([{ productoId: "a", cantidad: 3 }, { productoId: "b", cantidad: 3 }], vinos, "x"), null);
  assert.equal(validarKit([{ productoId: "a", cantidad: 2 }, { productoId: "b", cantidad: 1 }], vinos, "x"), null, "kit de 3");
  assert.match(validarKit([{ productoId: "a", cantidad: 1 }], vinos, "x"), /suma 1/);
  assert.match(validarKit([{ productoId: "a", cantidad: 24 }, { productoId: "b", cantidad: 1 }], vinos, "x"), /suma 25/);
  assert.equal(validarKit([{ productoId: "a", cantidad: 2 }, { productoId: "b", cantidad: 2 }, { productoId: "c", cantidad: 2 }], vinos, "x"), null);
  assert.match(validarKit([{ productoId: "a", cantidad: 3 }, { productoId: "e", cantidad: 3 }], vinos, "x"), /ya no existe/, "un vino de otro aliado no entra");
  assert.match(validarKit([{ productoId: "a", cantidad: 3 }, { productoId: "d", cantidad: 3 }], vinos, "x"), /visibles/);
  assert.match(validarKit([{ productoId: "a", cantidad: 3 }, { productoId: "a", cantidad: 3 }], vinos, "x"), /una sola vez/);
  assert.match(validarKit([{ productoId: "a", cantidad: 6 }], vinos, "otro"), /ya no existe/);
});

import { discountPercent } from "../lib/money.ts";

test("precio antes: descuento calculado y casos sin descuento", () => {
  assert.equal(discountPercent(38000, 30000), 21);
  assert.equal(discountPercent(50000, 25000), 50);
  assert.equal(discountPercent(null, 30000), null);
  assert.equal(discountPercent(30000, 30000), null);
  assert.equal(discountPercent(29000, 30000), null);
  assert.equal(discountPercent(30100, 30000), null); // 0.3 % se redondea a 0: no se muestra
});

test("validarVino: precio antes opcional y mayor que el final", () => {
  const ok = validarVino({ ...vinoBase, precio: "400", precio_antes: "480" }, opciones);
  assert.equal(ok.data.precio_antes_centavos, 48000);
  assert.equal(validarVino(vinoBase, opciones).data.precio_antes_centavos, null);
  assert.match(validarVino({ ...vinoBase, precio: "400", precio_antes: "400" }, opciones).errors.precio_antes, /mayor/);
  assert.match(validarVino({ ...vinoBase, precio: "400", precio_antes: "abc" }, opciones).errors.precio_antes, /vacío/);
});

import { kitSavingsCents } from "../lib/money.ts";

test("ahorro de un kit: suma por botella con precio antes", () => {
  assert.equal(kitSavingsCents([{ quantity: 3, priceCents: 30000, compareAtCents: 38000 }, { quantity: 3, priceCents: 31000, compareAtCents: null }]), 24000);
  assert.equal(kitSavingsCents([{ quantity: 6, priceCents: 30000 }]), 0);
  assert.equal(kitSavingsCents([{ quantity: 2, priceCents: 30000, compareAtCents: 29000 }]), 0);
});

test("validarVino (broker): precio acordado obligatorio, final nunca menor y margen mínimo con confirmación", () => {
  assert.match(validarVino({ ...vinoBase, precio_aliado: "" }, opciones).errors.precio_aliado, /acordado/);
  assert.match(validarVino({ ...vinoBase, precio: "290", precio_aliado: "300" }, opciones).errors.precio, /no puede ser menor/);
  // 340 sobre 300 = 11.8 % < 15 %: pide confirmar; con confirmación pasa y avisa que es bajo.
  const bajo = validarVino({ ...vinoBase, precio: "340", precio_aliado: "300" }, opciones);
  assert.equal(bajo.ok, false);
  assert.match(bajo.errors.precio, /mínimo/);
  const confirmado = validarVino({ ...vinoBase, precio: "340", precio_aliado: "300" }, { ...opciones, confirmarMargen: true });
  assert.equal(confirmado.ok, true);
  assert.equal(confirmado.margenBajo, true);
  assert.equal(confirmado.data.precio_aliado_centavos, 30000);
  const sano = validarVino({ ...vinoBase, precio: "353", precio_aliado: "300" }, opciones);
  assert.equal(sano.ok, true);
  assert.equal(sano.margenBajo, false);
});
