import { test } from "node:test";
import assert from "node:assert/strict";
import { buscarVinos, buscarArticulos, normalizar, palabras, sugerencias, uvasSugeridas, UVAS_SUGERIDAS } from "../lib/buscar/rules.ts";

const v = (slug, nombre, tipo, extra = {}) => ({
  slug,
  nombre,
  productor: extra.productor ?? "Levorato",
  tipo,
  tipoLabel: tipo,
  uva: extra.uva ?? null,
  region: extra.region ?? null,
  denominacion: extra.denominacion ?? null,
  anada: extra.anada ?? null,
  seleccion: "La Selezione",
  precioCentavos: 40000,
  imagen: null,
  disponible: extra.disponible ?? true,
  audio: true,
  descripcion: extra.descripcion ?? "",
});

const VINOS = [
  v("chardonnay", "Chardonnay Vento IGT 2024", "blanco", { uva: "Chardonnay", region: "Véneto", denominacion: "IGT", anada: 2024 }),
  v("merlot", "Merlot Veneto IGT 2024", "tinto", { uva: "Merlot", region: "Véneto", denominacion: "IGT", anada: 2024 }),
  v("amarone", "Amarone della Valpolicella Classico DOCG 2017", "tinto", { region: "Véneto", denominacion: "DOCG", anada: 2017 }),
  v("primitivo", "Primitivo di Manduria DOC 2023", "tinto", { uva: "Primitivo", region: "Puglia", productor: "Villa Fulvia (Levorato)" }),
  v("prosecco", "Prosecco DOC Spumante Brut Imperial", "espumoso", { uva: "Glera", productor: "Carlov / Carlos V" }),
  v("rose", "Rosé Extra Dry 921", "espumoso", { productor: "Collevento" }),
  v("blush", "Pinot Grigio delle Venezie DOC Blush (rosado) 2025", "rosado", { uva: "Pinot Grigio", region: "Delle Venezie" }),
  v("nebbiolo", "Langhe Nebbiolo", "tinto", { uva: "Nebbiolo", region: "Piamonte", productor: "Fiorella Bertino", disponible: false }),
];
const slugs = (q) => buscarVinos(VINOS, q).map((x) => x.slug);

test("normaliza acentos, mayúsculas y quita palabras vacías", () => {
  assert.equal(normalizar("Véneto ROSÉ"), "veneto rose");
  assert.deepEqual(palabras("un vino tinto del Véneto"), ["tinto", "veneto"]);
  assert.deepEqual(slugs(""), []);
  assert.deepEqual(slugs("vino de"), []);
});

test("busca por nombre, uva, región, productor y añada", () => {
  assert.deepEqual(slugs("amarone"), ["amarone"]);
  assert.deepEqual(slugs("glera"), ["prosecco"]);
  assert.deepEqual(slugs("puglia"), ["primitivo"]);
  assert.deepEqual(slugs("Bertino"), ["nebbiolo"]);
  assert.deepEqual(slugs("2017"), ["amarone"]);
  assert.ok(slugs("veneto").includes("merlot") && slugs("veneto").includes("chardonnay"));
});

test("todas las palabras cuentan: tinto + véneto no trae blancos", () => {
  const r = slugs("tinto veneto");
  assert.ok(r.includes("merlot") && r.includes("amarone"));
  assert.ok(!r.includes("chardonnay"));
});

test("sinónimos de tipo: burbujas, rosé, rojo", () => {
  assert.deepEqual(slugs("burbujas").sort(), ["prosecco", "rose"]);
  assert.ok(slugs("rose").includes("blush"));
  assert.ok(slugs("rosado").includes("rose")); // espumoso llamado "Rosé"
  assert.ok(slugs("rojo").includes("merlot"));
});

test("las palabras de tipo no se buscan en la descripción", () => {
  const conNota = [...VINOS, v("tinto-blancos", "Tinto con nota", "tinto", { descripcion: "Notas de frutos blancos" })];
  assert.ok(!buscarVinos(conNota, "blanco").some((x) => x.slug === "tinto-blancos"));
  assert.ok(buscarVinos(conNota, "frutos").some((x) => x.slug === "tinto-blancos"));
});

test("tolera un error de dedo en palabras largas", () => {
  assert.deepEqual(slugs("primitvo"), ["primitivo"]);
  assert.deepEqual(slugs("chardonay"), ["chardonnay"]);
  assert.deepEqual(slugs("prosecc"), ["prosecco"]);
  assert.deepEqual(slugs("zzzz"), []);
});

test("el nombre pesa más que la descripción y los agotados van al final", () => {
  const conDescripcion = [...VINOS, v("otro", "Otro tinto", "tinto", { descripcion: "Recuerda a un merlot suave" })];
  assert.equal(buscarVinos(conDescripcion, "merlot")[0].slug, "merlot");
  assert.equal(slugs("tinto").at(-1), "nebbiolo");
});

test("artículos por título y extracto", () => {
  const arts = [
    { slug: "prosecco", titulo: "Prosecco: qué es", categoria: "Del catálogo", extracto: "Un espumoso del Véneto." },
    { slug: "temperatura", titulo: "A qué temperatura servir", categoria: "Aprende", extracto: "Del espumoso al tinto." },
  ];
  assert.deepEqual(buscarArticulos(arts, "prosecco").map((a) => a.slug), ["prosecco"]);
  assert.deepEqual(buscarArticulos(arts, "espumoso").map((a) => a.slug), ["prosecco", "temperatura"]);
});

test("uvas sugeridas: la lista de Rafa, en su orden y solo las que encuentran vinos", () => {
  assert.deepEqual([...UVAS_SUGERIDAS], ["Chardonnay", "Cabernet Sauvignon", "Merlot", "Montepulciano", "Traminer", "Falanghina", "Soave", "Nebbiolo", "Sangiovese"]);
  const s = uvasSugeridas(VINOS);
  assert.ok(s.every((u) => buscarVinos(VINOS, u, 1).length > 0));
  assert.deepEqual(s, UVAS_SUGERIDAS.filter((u) => s.includes(u)));
});

test("sugerencias: uvas y regiones con más vinos disponibles", () => {
  const s = sugerencias(VINOS, 3);
  assert.equal(s[0], "Véneto");
  assert.ok(!s.includes("Piamonte")); // el único de Piamonte está agotado
});
