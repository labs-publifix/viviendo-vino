// Venta por botella (plan del 15 dic 2026): envío por selección, carrito por botella y reparto con envío. `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CONFIG_ENVIO_INICIAL, TARIFA_ESTANDAR, avanceEnvioGratis, cajasPara, cobroPorBotellas, envioSeleccion, progresoEnvioGratis, validarTarifa } from "../lib/envio/rules.ts";
import { formatMXNCuenta } from "../lib/money.ts";
import { MAX_BOTELLAS, agregar, desdeKits, fijarCantidad, puedeAgregar, validarLineas } from "../lib/cart/lineas.ts";
import { comisionMPEstimada, repartirCompra } from "../lib/admin/pedidos-rules.ts";
import { aplicarDescuento, descuentoNominal, textoMotivo, textoValor } from "../lib/descuentos/rules.ts";

const cfg = CONFIG_ENVIO_INICIAL;

test("tabla estándar (cotizador de Tres Guerras): caja chica $172.84, caja de 6 $374.68, cobro redondeado a $5", () => {
  assert.deepEqual([1, 2, 3, 5, 7, 8, 9, 13, 24].map((n) => cajasPara(n)), [
    { grandes: 0, chicas: 1 }, { grandes: 0, chicas: 1 }, { grandes: 1, chicas: 0 }, { grandes: 1, chicas: 0 },
    { grandes: 1, chicas: 1 }, { grandes: 1, chicas: 1 }, { grandes: 2, chicas: 0 }, { grandes: 2, chicas: 1 }, { grandes: 4, chicas: 0 },
  ]);
  assert.deepEqual(TARIFA_ESTANDAR.map((t) => [t.hastaBotellas, t.costoCentavos, t.cobroCentavos]), [
    [2, 17284, 17500], [6, 37468, 37500], [8, 54752, 55000], [12, 74936, 75000],
    [14, 92220, 92500], [18, 112404, 112500], [20, 129688, 130000], [24, 149872, 150000],
  ]);
  assert.deepEqual([1, 2, 3, 6, 7, 12, 24].map((n) => cobroPorBotellas(n, TARIFA_ESTANDAR)), [17500, 17500, 37500, 37500, 55000, 75000, 150000]);
  assert.equal(cobroPorBotellas(25, TARIFA_ESTANDAR), null, "más del tope no tiene tarifa");
  assert.equal(cobroPorBotellas(0, TARIFA_ESTANDAR), null);
  assert.equal(cobroPorBotellas(1.5, TARIFA_ESTANDAR), null);
});

test("envío por selección: debajo de $2,000 paga la tabla y el aliado la recibe; desde $2,000 es gratis con apoyo del 50 % del costo real", () => {
  const paga = envioSeleccion({ subtotalCentavos: 69000, botellas: 1 }, cfg, TARIFA_ESTANDAR);
  assert.deepEqual(paga, { ok: true, gratis: false, clienteCentavos: 17500, aliadoCentavos: 17500, apoyoCentavos: 0, faltaCentavos: 131000 });
  const seis = envioSeleccion({ subtotalCentavos: 240000, botellas: 6 }, cfg, TARIFA_ESTANDAR);
  assert.deepEqual(seis, { ok: true, gratis: true, clienteCentavos: 0, aliadoCentavos: 18734, apoyoCentavos: 18734, faltaCentavos: 0 }, "50 % de $374.68");
  const doce = envioSeleccion({ subtotalCentavos: 360000, botellas: 12 }, cfg, TARIFA_ESTANDAR);
  assert.equal(doce.ok && doce.apoyoCentavos, 37468, "50 % de $749.36");
  const casi = envioSeleccion({ subtotalCentavos: 199999, botellas: 4 }, cfg, TARIFA_ESTANDAR);
  assert.equal(casi.ok && casi.gratis, false);
  assert.equal(casi.ok && casi.clienteCentavos, 37500);
  assert.deepEqual(envioSeleccion({ subtotalCentavos: 0, botellas: 0 }, cfg, TARIFA_ESTANDAR), { ok: false, error: "sin-botellas" });
  assert.deepEqual(envioSeleccion({ subtotalCentavos: 50000, botellas: 4 }, cfg, [{ hastaBotellas: 3, cobroCentavos: 9900, costoCentavos: 9900 }]), { ok: false, error: "sin-tarifa" });
  assert.equal(avanceEnvioGratis(100000, cfg), 0.5);
  assert.equal(avanceEnvioGratis(300000, cfg), 1);
});

test("tabla del panel: escalones válidos, ordenados y que llegan al tope", () => {
  const ok = validarTarifa([{ hasta: "6", cobro: "375", costo: "374.68" }, { hasta: "2", cobro: "$175", costo: "172.84" }, { hasta: "", cobro: "", costo: "" }, { hasta: "24", cobro: "1,500", costo: "1498.72" }], 24);
  assert.deepEqual(ok, { ok: true, tabla: [{ hastaBotellas: 2, cobroCentavos: 17500, costoCentavos: 17284 }, { hastaBotellas: 6, cobroCentavos: 37500, costoCentavos: 37468 }, { hastaBotellas: 24, cobroCentavos: 150000, costoCentavos: 149872 }] });
  assert.equal(validarTarifa([{ hasta: "12", cobro: "200", costo: "200" }], 24).ok, false, "no llega a 24");
  assert.equal(validarTarifa([{ hasta: "3", cobro: "200", costo: "200" }, { hasta: "24", cobro: "150", costo: "150" }], 24).ok, false, "más botellas no cobra menos");
  assert.equal(validarTarifa([{ hasta: "3", cobro: "100", costo: "100" }, { hasta: "3", cobro: "120", costo: "120" }, { hasta: "24", cobro: "300", costo: "300" }], 24).ok, false, "tope repetido");
  assert.equal(validarTarifa([{ hasta: "30", cobro: "100", costo: "100" }], 24).ok, false);
  assert.equal(validarTarifa([{ hasta: "24", cobro: "abc", costo: "1" }], 24).ok, false);
  assert.equal(validarTarifa([{ hasta: "24", cobro: "100", costo: "" }], 24).ok, false, "falta el costo real");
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

test("reparto con envío: una selección gratis y otra que paga envío, un solo cobro", () => {
  // Selección 1: 5 botellas, $2,310, acordado 80 % ($1,848), envío gratis → el aliado recibe $1,848 + $187.34 (50 % de $374.68).
  // Selección 2: 1 botella de $690, acordado $552, paga $175 de envío → el aliado recibe $552 + $175.
  const r = repartirCompra([
    { subtotal: 231000, aliado: 184800, envioCliente: 0, envioAliado: 18734 },
    { subtotal: 69000, aliado: 55200, envioCliente: 17500, envioAliado: 17500 },
  ]);
  assert.deepEqual(r.map((x) => x.total), [231000, 86500]);
  assert.equal(r[0].total + r[1].total, 317500, "el cliente paga $3,175");
  assert.deepEqual(r.map((x) => x.aliado), [203534, 72700]);
  assert.deepEqual(r.map((x) => x.margen), [27466, 13800], "VV: $274.66 y $138 antes de Mercado Pago");
  assert.equal(r[0].mp + r[1].mp, comisionMPEstimada(317500), "una sola comisión, sobre todo el cobro");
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
  // El apoyo de un envío gratis también entra al piso.
  const conApoyo = aplicarDescuento({ tipo: "monto", valor: 50000, topeCentavos: null }, 231000, 184800, { cliente: 0, aliado: 18734 });
  const t2 = 231000 - conApoyo.descuento;
  assert.ok(t2 - comisionMPEstimada(t2) >= 184800 + 18734);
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

test("validarConfigEnvio", async () => {
  const { validarConfigEnvio } = await import("../lib/envio/rules.ts");
  const ok = validarConfigEnvio({ umbral: "$2,000", apoyo: "50 %", max: "24" });
  assert.deepEqual(ok, { ok: true, config: { umbralCentavos: 200000, apoyoBps: 5000, maxBotellas: 24 } });
  assert.equal(validarConfigEnvio({ umbral: "0", apoyo: "0", max: "1" }).ok, true, "envío gratis apagado");
  assert.equal(validarConfigEnvio({ umbral: "dos mil", apoyo: "50", max: "24" }).ok, false);
  assert.equal(validarConfigEnvio({ umbral: "2000", apoyo: "120", max: "24" }).ok, false);
  assert.equal(validarConfigEnvio({ umbral: "2000", apoyo: "50", max: "60" }).ok, false);
});

// ---------- Barra de envío gratis: cuadra al centavo (16 dic 2026) ----------

test("barra de envío gratis: lo que falta es el umbral menos la suma de las botellas de esa selección, al centavo", () => {
  assert.deepEqual(progresoEnvioGratis(150000, 200000), { gratis: false, faltaCentavos: 50000, avance: 0.75 });
  assert.deepEqual(progresoEnvioGratis(199999, 200000), { gratis: false, faltaCentavos: 1, avance: 199999 / 200000 });
  assert.deepEqual(progresoEnvioGratis(200000, 200000), { gratis: true, faltaCentavos: 0, avance: 1 });
  assert.deepEqual(progresoEnvioGratis(250000, 200000), { gratis: true, faltaCentavos: 0, avance: 1 });
  assert.equal(progresoEnvioGratis(0, 0).gratis, true);
  assert.equal(formatMXNCuenta(150000), "$1,500");
  assert.equal(formatMXNCuenta(129950), "$1,299.50");
  assert.equal(formatMXNCuenta(1), "$0.01");
});

test("barra de envío gratis: en 2,000 carritos al azar coincide con la suma de líneas y con lo que se cobra", () => {
  // Precios con y sin centavos, dos selecciones; generador determinista para que la prueba sea repetible.
  const precios = [30000, 31000, 31500, 35200, 40500, 46500, 54500, 67000, 143500, 29999, 41050];
  const wines = new Map(precios.map((p, i) => [`v${i}`, { slug: `v${i}`, name: `V${i}`, selection: i % 3 === 0 ? "b" : "a", priceCents: p, available: true, stock: null }]));
  let semilla = 42;
  const azar = (n) => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) % n);
  for (let k = 0; k < 2000; k++) {
    const lineas = [];
    let total = 0;
    for (const slug of wines.keys()) {
      const q = azar(4) === 0 ? 1 + azar(3) : 0;
      if (q && total + q <= MAX_BOTELLAS) { lineas.push({ slug, quantity: q }); total += q; }
    }
    if (!lineas.length) continue;
    const v = validarLineas(lineas, wines);
    assert.equal(v.ok, true);
    for (const g of v.grupos) {
      const sumaLineas = g.lines.reduce((s, l) => s + l.priceCents * l.quantity, 0);
      assert.equal(g.subtotalCents, sumaLineas);
      const barra = progresoEnvioGratis(g.subtotalCents, cfg.umbralCentavos);
      const cobro = envioSeleccion({ subtotalCentavos: g.subtotalCents, botellas: g.botellas }, cfg, TARIFA_ESTANDAR);
      assert.equal(cobro.ok, true);
      assert.equal(barra.gratis, cobro.gratis, "la barra y el cobro deciden igual el envío gratis");
      assert.equal(barra.faltaCentavos, Math.max(0, cfg.umbralCentavos - sumaLineas));
      assert.equal(barra.faltaCentavos, cobro.faltaCentavos);
    }
  }
});
