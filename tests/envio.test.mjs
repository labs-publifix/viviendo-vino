// Venta por botella (plan del 15 dic 2026): envío por selección, carrito por botella y reparto con envío. `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CONFIG_ENVIO_INICIAL, TARIFA_ESTANDAR, avanceEnvioGratis, cobroPorBotellas, envioSeleccion, validarTarifa } from "../lib/envio/rules.ts";
import { MAX_BOTELLAS, agregar, desdeKits, fijarCantidad, puedeAgregar, validarLineas } from "../lib/cart/lineas.ts";
import { comisionMPEstimada, repartirCompra } from "../lib/admin/pedidos-rules.ts";
import { aplicarDescuento, descuentoNominal, textoMotivo, textoValor } from "../lib/descuentos/rules.ts";

const cfg = CONFIG_ENVIO_INICIAL;

test("tabla estándar: $115 por cada caja de hasta 3 botellas (Matriz de envíos)", () => {
  assert.deepEqual([1, 3, 4, 6, 7, 12, 22, 24].map((n) => cobroPorBotellas(n, TARIFA_ESTANDAR)), [11500, 11500, 23000, 23000, 34500, 46000, 92000, 92000]);
  assert.equal(cobroPorBotellas(25, TARIFA_ESTANDAR), null, "más del tope no tiene tarifa");
  assert.equal(cobroPorBotellas(0, TARIFA_ESTANDAR), null);
  assert.equal(cobroPorBotellas(1.5, TARIFA_ESTANDAR), null);
});

test("envío por selección: debajo de $2,000 paga la tabla y el aliado la recibe; desde $2,000 es gratis con apoyo de $200", () => {
  const paga = envioSeleccion({ subtotalCentavos: 69000, botellas: 1 }, cfg, TARIFA_ESTANDAR);
  assert.deepEqual(paga, { ok: true, gratis: false, clienteCentavos: 11500, aliadoCentavos: 11500, apoyoCentavos: 0, faltaCentavos: 131000 });
  const justo = envioSeleccion({ subtotalCentavos: 200000, botellas: 4 }, cfg, TARIFA_ESTANDAR);
  assert.deepEqual(justo, { ok: true, gratis: true, clienteCentavos: 0, aliadoCentavos: 20000, apoyoCentavos: 20000, faltaCentavos: 0 });
  const casi = envioSeleccion({ subtotalCentavos: 199999, botellas: 4 }, cfg, TARIFA_ESTANDAR);
  assert.equal(casi.ok && casi.gratis, false);
  assert.equal(casi.ok && casi.clienteCentavos, 23000);
  assert.deepEqual(envioSeleccion({ subtotalCentavos: 0, botellas: 0 }, cfg, TARIFA_ESTANDAR), { ok: false, error: "sin-botellas" });
  assert.deepEqual(envioSeleccion({ subtotalCentavos: 50000, botellas: 4 }, cfg, [{ hastaBotellas: 3, cobroCentavos: 9900 }]), { ok: false, error: "sin-tarifa" });
  assert.equal(avanceEnvioGratis(100000, cfg), 0.5);
  assert.equal(avanceEnvioGratis(300000, cfg), 1);
});

test("tabla del panel: escalones válidos, ordenados y que llegan al tope", () => {
  const ok = validarTarifa([{ hasta: "6", cobro: "189" }, { hasta: "3", cobro: "$139" }, { hasta: "", cobro: "" }, { hasta: "24", cobro: "389.50" }], 24);
  assert.deepEqual(ok, { ok: true, tabla: [{ hastaBotellas: 3, cobroCentavos: 13900 }, { hastaBotellas: 6, cobroCentavos: 18900 }, { hastaBotellas: 24, cobroCentavos: 38950 }] });
  assert.equal(validarTarifa([{ hasta: "12", cobro: "200" }], 24).ok, false, "no llega a 24");
  assert.equal(validarTarifa([{ hasta: "3", cobro: "200" }, { hasta: "24", cobro: "150" }], 24).ok, false, "más botellas no cobra menos");
  assert.equal(validarTarifa([{ hasta: "3", cobro: "100" }, { hasta: "3", cobro: "120" }, { hasta: "24", cobro: "300" }], 24).ok, false, "tope repetido");
  assert.equal(validarTarifa([{ hasta: "30", cobro: "100" }], 24).ok, false);
  assert.equal(validarTarifa([{ hasta: "24", cobro: "abc" }], 24).ok, false);
  assert.equal(validarTarifa([], 24).ok, false);
});

// Catálogo de prueba: dos selecciones.
const wines = new Map([
  ["tinto-a", { slug: "tinto-a", name: "Tinto A", selection: "aliado-a", priceCents: 52000, available: true, stock: 10 }],
  ["blanco-a", { slug: "blanco-a", name: "Blanco A", selection: "aliado-a", priceCents: 41000, available: true, stock: null }],
  ["espumoso-b", { slug: "espumoso-b", name: "Espumoso B", selection: "aliado-b", priceCents: 69000, available: true, stock: 2 }],
  ["agotado-b", { slug: "agotado-b", name: "Agotado B", selection: "aliado-b", priceCents: 39000, available: false, stock: 0 }],
]);

test("carrito por botella: desde 1 botella, de cualquier selección, hasta 24 y con existencias", () => {
  let c = agregar([], "espumoso-b", wines);
  c = agregar(c, "tinto-a", wines, 2);
  c = agregar(c, "tinto-a", wines);
  assert.deepEqual(c, [{ slug: "espumoso-b", quantity: 1 }, { slug: "tinto-a", quantity: 3 }]);
  assert.deepEqual(puedeAgregar(c, "espumoso-b", wines, 2), { ok: false, reason: "no-stock", left: 2 });
  assert.deepEqual(puedeAgregar(c, "agotado-b", wines), { ok: false, reason: "sold-out" });
  assert.deepEqual(puedeAgregar(c, "no-existe", wines), { ok: false, reason: "unknown" });
  const lleno = [{ slug: "blanco-a", quantity: MAX_BOTELLAS }];
  assert.deepEqual(puedeAgregar(lleno, "tinto-a", wines), { ok: false, reason: "full" });
  assert.deepEqual(agregar(lleno, "tinto-a", wines), lleno, "si no cabe, no cambia");
  assert.deepEqual(fijarCantidad(c, "tinto-a", 0), [{ slug: "espumoso-b", quantity: 1 }]);
  assert.deepEqual(fijarCantidad(c, "blanco-a", 2).at(-1), { slug: "blanco-a", quantity: 2 });
});

test("carrito guardado con kits: se convierte a botellas sin perder ninguna", () => {
  const kits = [
    { items: [{ slug: "tinto-a", quantity: 4 }, { slug: "blanco-a", quantity: 2 }] },
    { items: [{ slug: "tinto-a", quantity: 6 }] },
  ];
  assert.deepEqual(desdeKits(kits), [{ slug: "tinto-a", quantity: 10 }, { slug: "blanco-a", quantity: 2 }]);
});

test("validar el carrito: agrupa por selección con precios del catálogo", () => {
  const v = validarLineas([{ slug: "tinto-a", quantity: 2 }, { slug: "espumoso-b", quantity: 1 }, { slug: "blanco-a", quantity: 1 }, { slug: "tinto-a", quantity: 1 }], wines);
  assert.equal(v.ok, true);
  assert.equal(v.botellas, 5);
  assert.deepEqual(v.grupos.map((g) => [g.selection, g.botellas, g.subtotalCents]), [["aliado-a", 4, 197000], ["aliado-b", 1, 69000]]);
  assert.equal(v.totalCents, 266000);
  assert.equal(validarLineas([], wines).error, "empty");
  assert.equal(validarLineas([{ slug: "tinto-a", quantity: 0 }], wines).error, "invalid-quantity");
  assert.equal(validarLineas([{ slug: "blanco-a", quantity: 20 }, { slug: "tinto-a", quantity: 5 }], wines).error, "too-many");
  assert.equal(validarLineas([{ slug: "agotado-b", quantity: 1 }], wines).error, "sold-out");
  assert.equal(validarLineas([{ slug: "x", quantity: 1 }], wines).error, "unknown-wine");
});

test("reparto con envío (ejemplo del plan): una selección gratis y otra que paga envío, un solo cobro", () => {
  // Terra Rossa: $2,310 de botellas, acordado 80 % ($1,848), envío gratis → el aliado recibe $1,848 + $200.
  // Valle Alto: $690, acordado $552, paga $139 de envío → el aliado recibe $552 + $139.
  const r = repartirCompra([
    { subtotal: 231000, aliado: 184800, envioCliente: 0, envioAliado: 20000 },
    { subtotal: 69000, aliado: 55200, envioCliente: 13900, envioAliado: 13900 },
  ]);
  assert.deepEqual(r.map((x) => x.total), [231000, 82900]);
  assert.equal(r[0].total + r[1].total, 313900, "el cliente paga $3,139");
  assert.deepEqual(r.map((x) => x.aliado), [204800, 69100]);
  assert.deepEqual(r.map((x) => x.margen), [26200, 13800], "VV: $262 y $138 antes de Mercado Pago");
  assert.equal(r[0].mp + r[1].mp, comisionMPEstimada(313900), "una sola comisión, sobre todo el cobro");
  for (const x of r) assert.equal(x.total - x.aliado, x.margen);
});

test("descuentos con envío: el piso incluye el envío del aliado; el código de envío gratis paga solo el envío", () => {
  // Porcentaje: no se aplica al envío.
  assert.equal(descuentoNominal({ tipo: "porcentaje", valor: 1000, topeCentavos: null }, 69000, 13900), 6900);
  // Envío gratis: descuenta lo que se paga de envío.
  assert.equal(descuentoNominal({ tipo: "envio_gratis", valor: 0, topeCentavos: null }, 69000, 13900), 13900);
  assert.equal(descuentoNominal({ tipo: "envio_gratis", valor: 0, topeCentavos: null }, 231000, 0), 0);
  // Una botella de $690 con acordado $552 y envío de $139: Viviendo Vino puede regalar el envío (margen $138 menos MP)… solo en parte.
  const d = aplicarDescuento({ tipo: "envio_gratis", valor: 0, topeCentavos: null }, 69000, 55200, { cliente: 13900, aliado: 13900 });
  assert.equal(d.recortado, true);
  const total = 69000 + 13900 - d.descuento;
  assert.ok(total - comisionMPEstimada(total) >= 55200 + 13900, "el aliado recibe botella + envío íntegros");
  // Con margen suficiente, el envío se regala completo.
  const ok = aplicarDescuento({ tipo: "envio_gratis", valor: 0, topeCentavos: null }, 150000, 90000, { cliente: 23000, aliado: 23000 });
  assert.deepEqual(ok, { descuento: 23000, recortado: false, nominal: 23000 });
  // El apoyo de $200 de un envío gratis también entra al piso.
  const conApoyo = aplicarDescuento({ tipo: "monto", valor: 50000, topeCentavos: null }, 231000, 184800, { cliente: 0, aliado: 20000 });
  const t2 = 231000 - conApoyo.descuento;
  assert.ok(t2 - comisionMPEstimada(t2) >= 204800);
  // Reparto con descuento por pedido (código de envío gratis en dos selecciones).
  const r = repartirCompra([
    { subtotal: 150000, aliado: 90000, envioCliente: 23000, envioAliado: 23000 },
    { subtotal: 80000, aliado: 50000, envioCliente: 11500, envioAliado: 11500 },
  ], 0, [23000, 11500]);
  assert.deepEqual(r.map((x) => [x.descuento, x.total, x.aliado]), [[23000, 150000, 113000], [11500, 80000, 61500]]);
  assert.equal(textoValor({ tipo: "envio_gratis", valor: 0, topeCentavos: null }), "Envío gratis");
  assert.equal(textoMotivo("min_botellas", { minBotellas: 6 }), "Este código aplica en compras desde 6 botellas.");
  assert.equal(textoMotivo("min_subtotal", { minSubtotalCentavos: 150000 }), "Este código aplica en compras desde $1,500.");
});
