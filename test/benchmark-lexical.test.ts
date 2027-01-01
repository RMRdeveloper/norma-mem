import assert from "node:assert/strict";
import test from "node:test";

import { parseContextIds, sameIdSequence } from "../scripts/benchmark/context-markdown.ts";
import { loadCorpusRules, loadLatencyRules, loadLexicalSpec, loadQueries } from "../scripts/benchmark/data.ts";
import {
  buildStopwordSet,
  canonicalSpecChecksum,
  normalizeText,
  reducePlural,
  tokenize,
  tokenMatchWeight,
} from "../scripts/benchmark/lint-lexical.ts";
import { seededShuffle } from "../scripts/benchmark/search-order.ts";
import { parseCliSearchOutput, parseMcpSearchOutput } from "../scripts/benchmark/search-variants.ts";
import type { SearchQuery } from "../scripts/benchmark/types.ts";
import { validateLexicalSpec, validateLexicalVectors } from "../scripts/benchmark/validate-core.ts";
import { buildDocTokenMaps, checkNoAnswerOverlap } from "../scripts/benchmark/validate-queries.ts";
import { createValidation } from "../scripts/benchmark/validation-types.ts";

test("lexical spec checksum, constants and golden vectors match production algorithm", () => {
  const spec = loadLexicalSpec();
  const rest = { ...spec };
  delete (rest as { spec_sha256?: string }).spec_sha256;
  assert.equal(canonicalSpecChecksum(rest), spec.spec_sha256);
  const errors = createValidation();
  validateLexicalSpec(errors);
  validateLexicalVectors(errors);
  assert.deepEqual(errors.errors, []);
  assert.equal(normalizeText("facturacio\u0301n"), "facturacion");
  assert.equal(reducePlural("buses"), "buse");
  assert.equal(reducePlural("ciudades"), "ciudade");
  assert.equal(reducePlural("policies"), "policy");
  assert.equal(reducePlural("statuses"), "status");
});

test("tokenization applies NFD, stopwords before plural and exact plural rules", () => {
  const spec = loadLexicalSpec();
  const stopwords = buildStopwordSet(spec);
  assert.deepEqual(tokenize("Reglas de facturación: 3 pagos", stopwords), ["facturacion", "pago"]);
  assert.deepEqual(tokenize("reglas normas rules norma reg regla rules", stopwords), []);
  assert.deepEqual(tokenize("análisis", stopwords), ["analisi"]);
  assert.equal(reducePlural("análisis"), "análisi");
  assert.equal(tokenMatchWeight("reg", "regla"), 0.6);
  assert.equal(tokenMatchWeight("reg", "reglaa"), 0.6);
  assert.equal(tokenMatchWeight("reg", "reglaxx"), 0);
  assert.equal(tokenMatchWeight("re", "regla"), 0);
  assert.equal(tokenMatchWeight("fact", "factura"), 0.6);
  assert.equal(tokenMatchWeight("fac", "factura"), 0);
  assert.equal(tokenMatchWeight("factura", "factura"), 1);
});

test("no_answer queries reject exact and prefix overlaps against 30 and 100 rules", () => {
  const spec = loadLexicalSpec();
  const stopwords = buildStopwordSet(spec);
  const maps = buildDocTokenMaps(loadCorpusRules(), loadLatencyRules());
  const errors = createValidation();
  const exactTokens = tokenize("factura", stopwords);
  checkNoAnswerOverlap({ query: { id: "Q-TEST", query: "factura" } as SearchQuery, tokens: exactTokens, maps, errors });
  assert.ok(errors.errors.some((issue) => issue.message.includes("corpus30")));
  const prefixErrors = createValidation();
  checkNoAnswerOverlap({
    query: { id: "Q-TEST2", query: "factur" } as SearchQuery,
    tokens: tokenize("factur", stopwords),
    maps,
    errors: prefixErrors,
  });
  assert.ok(prefixErrors.errors.some((issue) => issue.message.includes("weight 0.6")));
  const noAnswer = loadQueries().filter((query) => query.type === "no_answer");
  for (const query of noAnswer) {
    const real = createValidation();
    checkNoAnswerOverlap({ query, tokens: tokenize(query.query, stopwords), maps, errors: real });
    assert.deepEqual(real.errors, [], query.id);
    assert.ok(tokenize(query.query, stopwords).length > 0, query.id);
  }
});

test("context Markdown parser handles headers, accents, brackets, abstention and parse errors", () => {
  const es = "## [REG-FAC-001] Facturación mensual\n\nTexto [con corchetes].\n\n## [REG-IMP-001] Impuesto\n";
  const parsedEs = parseContextIds(es, "es");
  assert.equal(parsedEs.ok, true);
  assert.deepEqual(parsedEs.ids, ["REG-FAC-001", "REG-IMP-001"]);
  assert.equal(parsedEs.headings_count, 2);
  assert.equal(parsedEs.abstention, false);
  const emptyEs = parseContextIds("No hay reglas en la memoria para esta tarea.\n", "es");
  assert.equal(emptyEs.ok, true);
  assert.equal(emptyEs.abstention, true);
  const emptyEn = parseContextIds("There are no rules in memory for this task.", "en-US");
  assert.equal(emptyEn.ok, true);
  assert.equal(emptyEn.abstention, true);
  const invalid = parseContextIds("texto sin cabeceras", "es");
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error, "context_parse_error");
  assert.equal(parseContextIds("There are no rules in memory for this task.", "es").ok, false);
  assert.equal(sameIdSequence(["REG-FAC-001"], ["REG-FAC-001"]), true);
  assert.equal(sameIdSequence(["REG-FAC-001"], ["REG-FAC-002"]), false);
});

test("search output parsers fail explicitly on malformed JSON and missing abstention contract", () => {
  const bad = parseCliSearchOutput("{not-json", 5);
  assert.equal(bad.parse_state, "parse_error");
  assert.equal(bad.ids.length, 0);
  const malformed = parseMcpSearchOutput(JSON.stringify({ results: [] }), 4);
  assert.equal(malformed.parse_state, "parse_error");
  const emptyWithoutFlag = parseCliSearchOutput(JSON.stringify({ not_found: false, results: [] }), 3);
  assert.equal(emptyWithoutFlag.parse_state, "parse_error");
  const abstained = parseMcpSearchOutput(JSON.stringify({ not_found: true, results: [] }), 2);
  assert.equal(abstained.parse_state, "abstention");
  assert.equal(abstained.abstention, true);
});

test("seeded shuffle is deterministic for the frozen seed 20270101", () => {
  const items = Array.from({ length: 20 }, (_value, index) => `Q-ES-${String(index + 1).padStart(3, "0")}`);
  const first = seededShuffle(items, 20270101);
  const second = seededShuffle(items, 20270101);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, items);
  assert.deepEqual([...first].toSorted(), [...items].toSorted());
});
