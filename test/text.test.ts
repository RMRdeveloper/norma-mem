import assert from "node:assert/strict";
import test from "node:test";

import {
  STOPWORDS_ES,
  STOPWORDS_EN,
  buildSnippet,
  normalizeText,
  reducePlural,
  tokenMatchWeight,
  tokenize,
} from "#core/text.ts";

test("normalizeText lowercases and removes diacritics from precomposed and decomposed inputs", () => {
  assert.equal(normalizeText("Facturación Mensual"), "facturacion mensual");
  assert.equal(normalizeText("ÁÉÍÓÚÜÑ áéíóúüñ"), "aeiouun aeiouun");
  assert.equal(normalizeText("ENVÍOS"), "envios");
  assert.equal(normalizeText("e\u0301"), "e");
  assert.equal(normalizeText("¿CUÁNDO?"), "¿cuando?");
});

test("tokenize removes Spanish and English stopwords, single-character tokens and punctuation", () => {
  const spanishQuestion = tokenize("¿Cuándo se le cobra a un cliente que paga cada mes?");
  assert.deepEqual(spanishQuestion, ["cobra", "cliente", "paga", "mes"]);

  const spanishPlurals = tokenize("Las facturas de los clientes con descuentos y devoluciones en envíos");
  assert.deepEqual(spanishPlurals, ["factura", "cliente", "descuento", "devolucion", "envio"]);

  const englishQuestion = tokenize("When do we bill a customer who pays monthly invoices?");
  assert.deepEqual(englishQuestion, ["bill", "customer", "pays", "monthly", "invoice"]);

  const englishPlurals = tokenize("Policies, taxes, boxes, classes, addresses and statuses for users");
  assert.deepEqual(englishPlurals, ["policy", "tax", "box", "class", "address", "status", "user"]);

  assert.deepEqual(tokenize("The rules of the de la para los and"), []);
  assert.deepEqual(tokenize("a b c x 7 y1 zz"), ["y1", "zz"]);
  assert.deepEqual(tokenize("REG-FAC-001"), ["fac", "001"]);
  assert.deepEqual(tokenize("... --- ¿? ¡! —"), []);
  assert.deepEqual(tokenize(""), []);
});

test("stopword catalogs cover both languages and contain no empty entries", () => {
  assert.ok(STOPWORDS_ES.has("cuando"));
  assert.ok(STOPWORDS_ES.has("cuantos"));
  assert.ok(STOPWORDS_ES.has("para"));
  assert.ok(STOPWORDS_ES.has("devoluciones") === false);
  assert.ok(STOPWORDS_EN.has("when"));
  assert.ok(STOPWORDS_EN.has("who"));
  assert.ok(STOPWORDS_EN.has("the"));
  assert.ok(STOPWORDS_EN.has("invoices") === false);
  for (const stopword of [...STOPWORDS_ES, ...STOPWORDS_EN]) {
    assert.ok(stopword.length > 0);
    assert.equal(stopword, normalizeText(stopword));
  }
});

interface PluralCase {
  readonly token: string;
  readonly expected: string;
}

const pluralCases: readonly PluralCase[] = [
  { token: "facturas", expected: "factura" },
  { token: "clientes", expected: "cliente" },
  { token: "devoluciones", expected: "devolucion" },
  { token: "impuestos", expected: "impuesto" },
  { token: "envios", expected: "envio" },
  { token: "permisos", expected: "permiso" },
  { token: "invoices", expected: "invoice" },
  { token: "policies", expected: "policy" },
  { token: "taxes", expected: "tax" },
  { token: "boxes", expected: "box" },
  { token: "classes", expected: "class" },
  { token: "addresses", expected: "address" },
  { token: "statuses", expected: "status" },
  { token: "users", expected: "user" },
  { token: "discounts", expected: "discount" },
  { token: "returns", expected: "return" },
  { token: "class", expected: "class" },
  { token: "business", expected: "business" },
  { token: "gas", expected: "gas" },
  { token: "mes", expected: "mes" },
  { token: "dias", expected: "dias" },
];

for (const testCase of pluralCases) {
  test(`reducePlural(${testCase.token}) returns ${testCase.expected}`, () => {
    assert.equal(reducePlural(testCase.token), testCase.expected);
  });
}

test("tokenMatchWeight gives 1 for exact matches and 0.6 for bounded shared prefixes", () => {
  assert.equal(tokenMatchWeight("factura", "factura"), 1);
  assert.equal(tokenMatchWeight("bill", "billing"), 0.6);
  assert.equal(tokenMatchWeight("billing", "bill"), 0.6);
  assert.equal(tokenMatchWeight("pay", "pays"), 0.6);
  assert.equal(tokenMatchWeight("month", "monthly"), 0.6);
  assert.equal(tokenMatchWeight("fac", "fact"), 0.6);
  assert.equal(tokenMatchWeight("fact", "factura"), 0.6);
  assert.equal(tokenMatchWeight("factura", "facturacion"), 0);
  assert.equal(tokenMatchWeight("fact", "facturacion"), 0);
  assert.equal(tokenMatchWeight("re", "refund"), 0);
  assert.equal(tokenMatchWeight("refund", "return"), 0);
  assert.equal(tokenMatchWeight("factura", "facturo"), 0);
  assert.equal(tokenMatchWeight("", "factura"), 0);
  assert.equal(tokenMatchWeight("factura", ""), 0);
  assert.equal(tokenMatchWeight("", ""), 0);
});

test("buildSnippet collapses whitespace and returns short bodies unchanged", () => {
  assert.equal(
    buildSnippet("  Las facturas\nse emiten   el último día hábil.  ", ["factura"]),
    "Las facturas se emiten el último día hábil.",
  );
  assert.equal(buildSnippet("", ["factura"]), "");
  assert.equal(buildSnippet("   \n\t  ", ["factura"]), "");
});

test("buildSnippet centers a 180-character window around the first body match", () => {
  const filler = "contexto adicional ".repeat(20);
  const body = `${filler}El descuento máximo es del quince por ciento. ${filler}`;
  const snippet = buildSnippet(body, tokenize("descuento"));
  assert.equal(snippet.startsWith("…"), true);
  assert.equal(snippet.endsWith("…"), true);
  assert.equal(snippet.includes("descuento"), true);
  const inner = Array.from(snippet.slice(1, -1));
  assert.ok(inner.length <= 180);
  assert.ok(inner.length >= 170);
});

test("buildSnippet handles matches near the beginning and near the end", () => {
  const startBody = `Factura mensual. ${"contenido ".repeat(40)}descuento`;
  const startSnippet = buildSnippet(startBody, tokenize("factura"));
  assert.equal(startSnippet.startsWith("Factura mensual."), true);
  assert.equal(startSnippet.endsWith("…"), true);
  assert.equal(startSnippet.includes("descuento"), false);
  assert.ok([...startSnippet].length <= 181);

  const endBody = `${"relleno ".repeat(40)}El descuento máximo es del quince por ciento.`;
  const endSnippet = buildSnippet(endBody, tokenize("descuento"));
  assert.equal(endSnippet.startsWith("…"), true);
  assert.equal(endSnippet.endsWith("por ciento."), true);
  assert.equal(endSnippet.includes("descuento"), true);
  assert.ok([...endSnippet].length <= 181);
});

test("buildSnippet matches ignoring case and diacritics while preserving the original text", () => {
  const body = `La FACTURACIÓN mensual se emite el último día hábil. ${"relleno ".repeat(40)}facturacion`;
  const snippet = buildSnippet(body, tokenize("facturación"));
  assert.equal(snippet.startsWith("La FACTURACIÓN mensual"), true);
  assert.equal(snippet.includes("FACTURACIÓN"), true);
  assert.equal(snippet.endsWith("…"), true);
});

test("buildSnippet falls back to the start of the body when there is no body match", () => {
  const body = `Contenido inicial ${"palabra ".repeat(40)}`;
  const snippet = buildSnippet(body, tokenize("inexistente"));
  assert.equal(snippet.startsWith("Contenido inicial"), true);
  assert.equal(snippet.endsWith("…"), true);
  assert.ok([...snippet].length <= 181);
});

test("buildSnippet slices by code points and keeps surrogate pairs intact", () => {
  const body = `${"😀 ".repeat(50)}factura ${"relleno ".repeat(40)}`;
  const snippet = buildSnippet(body, tokenize("factura"));
  assert.equal(snippet.includes("factura"), true);
  assert.equal(snippet.isWellFormed(), true);
});
