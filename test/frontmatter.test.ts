import assert from "node:assert/strict";
import test from "node:test";

import { normalizeBody, normalizeNewlines, parseFrontmatter, serializeFrontmatter } from "#core/frontmatter.ts";
import { ERROR_CODES, VALIDATION_REASONS } from "#core/types.ts";

import { requireErr, requireOk } from "./helpers.ts";

test("normalizeNewlines strips a leading BOM and converts CRLF and CR to LF", () => {
  assert.equal(normalizeNewlines("\uFEFFa\r\nb\rc\n"), "a\nb\nc\n");
  assert.equal(normalizeNewlines("a\uFEFFb"), "a\uFEFFb");
});

test("normalizeBody removes surrounding blank lines and keeps inner Markdown", () => {
  assert.equal(normalizeBody("\r\n\r\n  Texto\r\n\r\nSegunda\r\n\r\n"), "  Texto\n\nSegunda");
  assert.equal(normalizeBody("\n \n"), "");
});

test("parseFrontmatter reads BOM and CRLF documents and normalizes the body", () => {
  const source =
    "\uFEFF---\r\nid: REG-FAC-001\r\ntags:\r\n  - facturacion\r\n  - facturas\r\n---\r\n\r\n  Texto\r\n\r\nSegunda\r\n";
  const parsed = requireOk(parseFrontmatter(source));
  assert.deepEqual(parsed.data, { id: "REG-FAC-001", tags: ["facturacion", "facturas"] });
  assert.equal(parsed.body, "  Texto\n\nSegunda");
});

test("parseFrontmatter accepts an empty body after the closing delimiter", () => {
  const parsed = requireOk(parseFrontmatter("---\na: 1\n---"));
  assert.deepEqual(parsed.data, { a: 1 });
  assert.equal(parsed.body, "");
});

test("parseFrontmatter reports missing, unterminated and non-mapping frontmatter", () => {
  const missing = requireErr(parseFrontmatter("# Solo cuerpo\n"));
  assert.equal(missing.code, ERROR_CODES.validation);
  assert.equal(missing.params["reason"], VALIDATION_REASONS.missingFrontmatter);

  const unterminated = requireErr(parseFrontmatter("---\nid: REG-FAC-001\nBody\n"));
  assert.equal(unterminated.code, ERROR_CODES.validation);
  assert.equal(unterminated.params["reason"], VALIDATION_REASONS.unterminatedFrontmatter);

  const list = requireErr(parseFrontmatter("---\n- uno\n- dos\n---\n\nBody\n"));
  assert.equal(list.code, ERROR_CODES.validation);
  assert.equal(list.params["reason"], VALIDATION_REASONS.invalidFrontmatter);

  const empty = requireErr(parseFrontmatter("---\n---\n\nBody\n"));
  assert.equal(empty.code, ERROR_CODES.validation);
  assert.equal(empty.params["reason"], VALIDATION_REASONS.invalidFrontmatter);
});

test("parseFrontmatter rejects invalid YAML and duplicate keys", () => {
  const invalidYaml = requireErr(parseFrontmatter("---\nid: [unclosed\n---\n\nBody\n"));
  assert.equal(invalidYaml.code, ERROR_CODES.validation);
  assert.equal(invalidYaml.params["reason"], VALIDATION_REASONS.invalidYaml);
  assert.ok(invalidYaml.cause instanceof Error);

  const duplicateKeys = requireErr(parseFrontmatter("---\nid: REG-A-001\nid: REG-B-001\n---\n\nBody\n"));
  assert.equal(duplicateKeys.code, ERROR_CODES.validation);
  assert.equal(duplicateKeys.params["reason"], VALIDATION_REASONS.invalidYaml);
});

test("serializeFrontmatter writes canonical LF with quoted dates and a final newline", () => {
  const data = {
    id: "REG-FAC-001",
    title: "Facturación mensual",
    tags: ["facturacion", "facturas"],
    updated_at: "2027-01-01",
    created_at: "2027-01-01T05:10:00.000Z",
  };
  const markdown = serializeFrontmatter(data, "\nLas facturas se emiten cada mes.\n\n");
  assert.equal(markdown.includes("\r"), false);
  assert.equal(markdown.startsWith("\uFEFF"), false);
  assert.match(markdown, /updated_at: "2027-01-01"\n/u);
  assert.match(markdown, /created_at: "2027-01-01T05:10:00\.000Z"\n/u);
  assert.equal(markdown.endsWith("---\n\nLas facturas se emiten cada mes.\n"), true);
  const roundtrip = requireOk(parseFrontmatter(markdown));
  assert.deepEqual(roundtrip.data, data);
  assert.equal(roundtrip.body, "Las facturas se emiten cada mes.");
});

test("serializeFrontmatter omits the blank separator when the body is empty", () => {
  const markdown = serializeFrontmatter({ id: "REG-FAC-001" }, "");
  assert.equal(markdown, "---\nid: REG-FAC-001\n---\n");
  assert.equal(requireOk(parseFrontmatter(markdown)).body, "");
});

test("Markdown bodies containing delimiters survive a serialize/parse roundtrip", () => {
  const data = {
    title: "Regla con separadores",
    nested: { enabled: true, labels: ["uno", "dos"] },
  };
  const body = "Intro\n\n---\n\nCierre con `código` y : dos puntos.";
  const markdown = serializeFrontmatter(data, body);
  const parsed = requireOk(parseFrontmatter(markdown));
  assert.deepEqual(parsed.data, data);
  assert.equal(parsed.body, body);
});
