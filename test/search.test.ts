import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_SEARCH_LIMIT, SEARCH_FIELD_WEIGHTS, searchRules } from "#core/search.ts";

import { makeRule } from "./helpers.ts";

function assertApprox(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
}

function ids(hits: ReturnType<typeof searchRules>): readonly string[] {
  return hits.map((hit) => hit.rule.id);
}

test("search field weights match the documented values", () => {
  assert.deepEqual(SEARCH_FIELD_WEIGHTS, { title: 4, tags: 3.5, id: 3, scope: 2.5, body: 1 });
  assert.equal(DEFAULT_SEARCH_LIMIT, 5);
});

test("field weights rank title above tags, id, scope and body for identical single-token matches", () => {
  const rules = [
    makeRule({ id: "REG-DELTA-001", title: "Norma general", body: "Contenido sobre zeta en la regla." }),
    makeRule({ id: "REG-GAMMA-001", title: "Norma general", scope: ["zeta"], body: "Contenido general." }),
    makeRule({ id: "REG-ZETA-001", title: "Norma general", body: "Contenido general." }),
    makeRule({ id: "REG-BETA-001", title: "Norma general", tags: ["zeta"], body: "Contenido general." }),
    makeRule({ id: "REG-ALFA-001", title: "Zeta mensual", body: "Contenido general." }),
  ];
  const hits = searchRules(rules, "zeta");
  assert.deepEqual(ids(hits), ["REG-ALFA-001", "REG-BETA-001", "REG-ZETA-001", "REG-GAMMA-001", "REG-DELTA-001"]);
  assert.deepEqual(
    hits.map((hit) => hit.score),
    [4, 3.5, 3, 2.5, 1],
  );
});

test("scores combine field weights, saturated term frequency and coverage", () => {
  const rule = makeRule({
    id: "REG-FAC-001",
    title: "Facturación mensual",
    tags: ["facturas"],
    scope: ["billing"],
    body: "Las facturas se emiten el último día hábil de cada mes.",
  });
  const hits = searchRules([rule], "facturas");
  assert.equal(hits.length, 1);
  assertApprox(hits[0]?.score ?? 0, 4.5);

  const combined = makeRule({
    id: "REG-COM-001",
    title: "Factura",
    tags: ["factura"],
    scope: ["factura"],
    body: "factura",
  });
  const combinedHit = searchRules([combined], "factura")[0];
  assertApprox(combinedHit?.score ?? 0, 11);

  const once = makeRule({ id: "REG-ALFA-001", title: "Norma general", body: "factura" });
  const many = makeRule({ id: "REG-BETA-001", title: "Norma general", body: "factura factura factura" });
  const onceScore = searchRules([once], "factura")[0]?.score ?? 0;
  const manyScore = searchRules([many], "factura")[0]?.score ?? 0;
  assertApprox(onceScore, 1);
  assertApprox(manyScore, 1 + Math.log(3));
  assert.ok(manyScore > onceScore);
  assert.ok(manyScore < 3 * onceScore);

  const both = makeRule({ id: "REG-BOTH-001", title: "Norma general", body: "descuento y envío" });
  const partial = makeRule({ id: "REG-PART-001", title: "Norma general", body: "descuento solamente" });
  const strongPartial = makeRule({ id: "REG-STRONG-001", title: "Descuento", body: "Norma general" });
  const coverageHits = searchRules([partial, both, strongPartial], "descuento envío");
  assert.deepEqual(ids(coverageHits), ["REG-STRONG-001", "REG-BOTH-001", "REG-PART-001"]);
  assertApprox(coverageHits[0]?.score ?? 0, 2.8);
  assertApprox(coverageHits[1]?.score ?? 0, 2);
  assertApprox(coverageHits[2]?.score ?? 0, 0.7);
});

test("prefix matches score 0.6 and lose to exact matches in the same field", () => {
  const exact = makeRule({ id: "REG-EXAC-001", title: "Bill policy", body: "Norma general." });
  const prefix = makeRule({ id: "REG-PREF-001", title: "Billing policy", body: "Norma general." });
  const hits = searchRules([prefix, exact], "bill");
  assert.deepEqual(ids(hits), ["REG-EXAC-001", "REG-PREF-001"]);
  assertApprox(hits[0]?.score ?? 0, 4);
  assertApprox(hits[1]?.score ?? 0, 2.4);
});

test("search normalizes accents, case, plurals and stopwords for both languages", () => {
  const rule = makeRule({
    id: "REG-FAC-001",
    title: "Facturación mensual",
    tags: ["facturas"],
    scope: ["billing"],
    body: "Las facturas se emiten el último día hábil de cada mes.",
  });
  assert.equal(searchRules([rule], "FACTURACIÓN").length, 1);
  assert.equal(searchRules([rule], "facturaciones").length, 1);
  assert.equal(searchRules([rule], "mensual").length, 1);
  assert.equal(searchRules([rule], "facturas").length, 1);
  assertApprox(searchRules([rule], "facturas")[0]?.score ?? 0, 4.5);
  assert.equal(searchRules([rule], "Facturación Mensual").length, 1);
  assert.deepEqual(searchRules([rule], "los de la el"), []);
  assert.deepEqual(searchRules([rule], "vacaciones argentina"), []);
  assert.deepEqual(searchRules([rule], "¿cuándo se cobra?"), []);
  assert.deepEqual(searchRules([rule], ""), []);

  const englishRule = makeRule({
    id: "REG-INV-001",
    title: "Monthly invoicing",
    tags: ["billing", "invoices"],
    scope: ["finance"],
    body: "Invoices are issued on the last business day of each month. Customers are billed monthly.",
  });
  assert.equal(searchRules([englishRule], "invoices").length, 1);
  assert.equal(searchRules([englishRule], "When do we bill a customer who pays monthly?").length, 1);
  assert.deepEqual(searchRules([englishRule], "vacation in Argentina"), []);
});

test("deprecated rules are excluded by default and included on request", () => {
  const active = makeRule({ id: "REG-ACT-001", title: "Descuento activo", body: "Contenido general." });
  const deprecated = makeRule({
    id: "REG-DEP-001",
    title: "Descuento deprecado",
    body: "Contenido general.",
    status: "deprecated",
  });
  assert.deepEqual(ids(searchRules([active, deprecated], "descuento")), ["REG-ACT-001"]);
  assert.deepEqual(ids(searchRules([deprecated], "descuento")), []);
  assert.deepEqual(ids(searchRules([active, deprecated], "descuento", { includeDeprecated: true })), [
    "REG-ACT-001",
    "REG-DEP-001",
  ]);
  assert.deepEqual(ids(searchRules([deprecated], "descuento", { includeDeprecated: true })), ["REG-DEP-001"]);
});

test("ties are ordered by rule ID ascending regardless of input order and limit slices the result", () => {
  const ruleB = makeRule({ id: "REG-B-001", title: "Norma uno", body: "Contenido sobre palabra." });
  const ruleA = makeRule({ id: "REG-A-001", title: "Norma uno", body: "Contenido sobre palabra." });
  const ruleC = makeRule({ id: "REG-C-001", title: "Norma uno", body: "Contenido sobre palabra." });
  assert.deepEqual(ids(searchRules([ruleB, ruleA, ruleC], "palabra")), ["REG-A-001", "REG-B-001", "REG-C-001"]);
  assert.deepEqual(ids(searchRules([ruleC, ruleB, ruleA], "palabra", { limit: 2 })), ["REG-A-001", "REG-B-001"]);
  assert.deepEqual(ids(searchRules([ruleA, ruleB], "palabra", { limit: 1 })), ["REG-A-001"]);
  assert.deepEqual(searchRules([ruleA, ruleB], "palabra", { limit: 0 }), []);
  assert.deepEqual(searchRules([ruleA, ruleB], "palabra", { limit: -3 }), []);
  assert.deepEqual(ids(searchRules([ruleA, ruleB], "palabra", { limit: 99 })), ["REG-A-001", "REG-B-001"]);
  assert.deepEqual(searchRules([], "palabra"), []);
});

test("repeated query tokens do not change the score", () => {
  const rule = makeRule({ id: "REG-ALFA-001", title: "Norma general", body: "factura" });
  const once = searchRules([rule], "factura")[0]?.score ?? 0;
  const repeated = searchRules([rule], "factura factura factura")[0]?.score ?? 0;
  assertApprox(repeated, once);
});

test("hits expose the rule, path and a snippet around the first body match", () => {
  const rule = makeRule({
    id: "REG-SNI-001",
    title: "Norma general",
    body: `${"relleno ".repeat(40)}factura mensual ${"relleno ".repeat(40)}`,
  });
  const hits = searchRules([rule], "factura");
  assert.equal(hits.length, 1);
  const hit = hits[0];
  assert.equal(hit?.rule, rule);
  assert.equal(hit?.path, "norma/rules/REG-SNI-001.md");
  assert.equal(hit?.snippet.startsWith("…"), true);
  assert.equal(hit?.snippet.endsWith("…"), true);
  assert.equal(hit?.snippet.includes("factura"), true);
  assert.ok([...(hit?.snippet ?? "")].length <= 182);
  assertApprox(hit?.score ?? 0, 1);
});
