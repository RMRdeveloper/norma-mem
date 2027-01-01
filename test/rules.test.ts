import assert from "node:assert/strict";
import test from "node:test";

import { serializeFrontmatter } from "#core/frontmatter.ts";
import {
  parseProposalId,
  parseRule,
  parseRuleId,
  proposalFileName,
  ruleFileName,
  ruleToMarkdown,
} from "#core/rules.ts";
import {
  ERROR_CODES,
  LIMITS,
  RELATION_TYPES,
  VALIDATION_REASONS,
  type ErrorParams,
  type RelationType,
} from "#core/types.ts";

import { requireErr, requireOk } from "./helpers.ts";

const BASE_RULE: Readonly<Record<string, unknown>> = {
  id: "REG-FAC-001",
  title: "Facturación mensual",
  status: "active",
  version: 1,
  owner: "Finanzas",
  tags: ["facturacion"],
  scope: ["billing"],
  updated_at: "2027-01-01",
  approved_by: "Ronald M.",
};

const VALID_RELATION_TYPES: readonly RelationType[] = [
  "depends_on",
  "exception_to",
  "supersedes",
  "refines",
  "part_of",
  "related_to",
];

function ruleMarkdown(overrides: Readonly<Record<string, unknown>> = {}, body = "Cuerpo de la regla."): string {
  return serializeFrontmatter({ ...BASE_RULE, ...overrides }, body);
}

function ruleWithout(field: string): string {
  const entries = Object.entries(BASE_RULE).filter(([key]) => key !== field);
  return serializeFrontmatter(Object.fromEntries(entries), "Cuerpo de la regla.");
}

function assertErrorParams(result: ReturnType<typeof parseRule>, code: string, expected: ErrorParams = {}): void {
  const error = requireErr(result);
  assert.equal(error.code, code);
  for (const [key, value] of Object.entries(expected)) {
    assert.equal(error.params[key], value);
  }
}

test("rule IDs and proposal IDs follow their documented formats", () => {
  for (const valid of ["REG-FAC-001", "A-B", "REG-1", "AB-CD-EF-9"]) {
    assert.equal(requireOk(parseRuleId(valid)), valid);
  }
  for (const invalid of ["reg-fac-001", "REG", "REG-", "-REG", "REG--1", "REG_1", "", "R".repeat(65)]) {
    const error = requireErr(parseRuleId(invalid));
    assert.equal(error.code, ERROR_CODES.validation);
    assert.equal(error.params["reason"], VALIDATION_REASONS.invalidRuleId);
  }
  for (const valid of ["P-0001", "P-0042", "P-12345"]) {
    assert.equal(requireOk(parseProposalId(valid)), valid);
  }
  for (const invalid of ["P-001", "p-0001", "P-0001x", "P-1", "0001", ""]) {
    const error = requireErr(parseProposalId(invalid));
    assert.equal(error.code, ERROR_CODES.validation);
    assert.equal(error.params["reason"], VALIDATION_REASONS.invalidProposalId);
  }
  assert.equal(ruleFileName(requireOk(parseRuleId("REG-FAC-001"))), "REG-FAC-001.md");
  assert.equal(proposalFileName(requireOk(parseProposalId("P-0001"))), "P-0001.md");
});

test("the relation vocabulary contains the six documented types", () => {
  assert.deepEqual([...RELATION_TYPES], VALID_RELATION_TYPES);
});

test("parseRule reads the documented example and normalizes tags, scope and body", () => {
  const source = `---
id: REG-FAC-001
title: Facturación mensual
status: active
version: 2
owner: Finanzas
source: Política de facturación v3, sección 2
tags:
  - facturacion
  - facturas
scope:
  - billing
updated_at: "2027-01-01"
approved_by: "Ronald M."
---

Las facturas se emiten el último día hábil de cada mes.

Los clientes con contrato anual reciben una factura anual consolidada.
`;
  const rule = requireOk(parseRule(source));
  assert.equal(rule.id, "REG-FAC-001");
  assert.equal(rule.title, "Facturación mensual");
  assert.equal(rule.status, "active");
  assert.equal(rule.version, 2);
  assert.equal(rule.owner, "Finanzas");
  assert.equal(rule.source, "Política de facturación v3, sección 2");
  assert.deepEqual(rule.tags, ["facturacion", "facturas"]);
  assert.deepEqual(rule.scope, ["billing"]);
  assert.deepEqual(rule.relations, []);
  assert.equal(rule.updated_at, "2027-01-01");
  assert.equal(rule.approved_by, "Ronald M.");
  assert.equal(
    rule.body,
    "Las facturas se emiten el último día hábil de cada mes.\n\nLos clientes con contrato anual reciben una factura anual consolidada.",
  );
  assert.deepEqual(rule.extra, {});
});

test("tags and scope are trimmed, deduplicated case-insensitively and drop empty values", () => {
  const rule = requireOk(
    parseRule(
      ruleMarkdown({
        tags: [" Ventas ", "ventas", "", "  ", "Facturación", "facturación", "API"],
        scope: ["Billing", "billing", "billing "],
      }),
    ),
  );
  assert.deepEqual(rule.tags, ["Ventas", "Facturación", "API"]);
  assert.deepEqual(rule.scope, ["Billing"]);
});

test("unknown rule fields are preserved at the end of canonical serialization", () => {
  const source = ruleMarkdown({
    zeta: "final",
    alpha: 42,
    middle: { nested: true },
    title: "Facturación mensual",
  });
  const rule = requireOk(parseRule(source));
  assert.deepEqual(rule.extra, { alpha: 42, middle: { nested: true }, zeta: "final" });
  const markdown = ruleToMarkdown(rule);
  const keys = markdown
    .split("---\n")[1]
    ?.split("\n")
    .filter((line) => line.length > 0 && !line.startsWith(" ") && !line.startsWith("- "))
    .map((line) => line.split(":")[0]);
  assert.deepEqual(keys, [
    "id",
    "title",
    "status",
    "version",
    "owner",
    "tags",
    "scope",
    "updated_at",
    "approved_by",
    "alpha",
    "middle",
    "zeta",
  ]);
  assert.equal(markdown.includes("\r"), false);
  assert.match(markdown, /updated_at: "2027-01-01"\n/u);
  const reparsed = requireOk(parseRule(markdown));
  assert.deepEqual(reparsed, rule);
});

test("canonical serialization places source and non-empty relations in fixed positions", () => {
  const source = ruleMarkdown({
    source: "Manual v2",
    relations: [
      { type: "depends_on", target: "REG-BASE-001" },
      { type: "related_to", target: "REG-OTHER-001" },
    ],
  });
  const rule = requireOk(parseRule(source));
  assert.deepEqual(rule.relations, [
    { type: "depends_on", target: "REG-BASE-001" },
    { type: "related_to", target: "REG-OTHER-001" },
  ]);
  const markdown = ruleToMarkdown(rule);
  const keys = markdown
    .split("---\n")[1]
    ?.split("\n")
    .filter((line) => line.length > 0 && !line.startsWith(" ") && !line.startsWith("- "))
    .map((line) => line.split(":")[0]);
  assert.deepEqual(keys, [
    "id",
    "title",
    "status",
    "version",
    "owner",
    "source",
    "tags",
    "scope",
    "relations",
    "updated_at",
    "approved_by",
  ]);
  assert.equal(requireOk(parseRule(markdown)).relations.length, 2);
});

test("empty tags, scope and relations are serialized canonically without relations", () => {
  const rule = requireOk(parseRule(ruleMarkdown({ tags: [], scope: [], relations: [] })));
  const markdown = ruleToMarkdown(rule);
  assert.match(markdown, /\ntags: \[\]\n/u);
  assert.match(markdown, /\nscope: \[\]\n/u);
  assert.equal(markdown.includes("relations:"), false);
  assert.deepEqual(requireOk(parseRule(markdown)), rule);
});

test("parseRule validates required fields, lengths, versions and dates", () => {
  assertErrorParams(parseRule(ruleWithout("title")), ERROR_CODES.validation, { field: "title" });
  assertErrorParams(parseRule(ruleMarkdown({ id: "bad-id" })), ERROR_CODES.validation, {
    reason: VALIDATION_REASONS.invalidRuleId,
  });
  assertErrorParams(parseRule(ruleMarkdown({ title: "   " })), ERROR_CODES.validation, {
    field: "title",
    reason: VALIDATION_REASONS.empty,
  });
  assertErrorParams(parseRule(ruleMarkdown({ title: "x".repeat(LIMITS.maxTitleLength + 1) })), ERROR_CODES.validation, {
    field: "title",
    reason: VALIDATION_REASONS.tooLong,
  });
  assertErrorParams(parseRule(ruleMarkdown({ version: 0 })), ERROR_CODES.validation, { field: "version" });
  assertErrorParams(parseRule(ruleMarkdown({ version: 1.5 })), ERROR_CODES.validation, { field: "version" });
  assertErrorParams(parseRule(ruleMarkdown({ version: "1" })), ERROR_CODES.validation, { field: "version" });
  assertErrorParams(parseRule(ruleMarkdown({ owner: "" })), ERROR_CODES.validation, { field: "owner" });
  assertErrorParams(parseRule(ruleMarkdown({ owner: "x".repeat(LIMITS.maxOwnerLength + 1) })), ERROR_CODES.validation, {
    field: "owner",
  });
  assertErrorParams(
    parseRule(ruleMarkdown({ source: "x".repeat(LIMITS.maxSourceLength + 1) })),
    ERROR_CODES.validation,
    {
      field: "source",
    },
  );
  assertErrorParams(parseRule(ruleMarkdown({ updated_at: "2027-02-30" })), ERROR_CODES.validation, {
    field: "updated_at",
    reason: VALIDATION_REASONS.invalidDate,
  });
  assertErrorParams(parseRule(ruleMarkdown({ approved_by: " " })), ERROR_CODES.validation, {
    field: "approved_by",
  });
  assertErrorParams(parseRule(ruleMarkdown({}, "   \n\n")), ERROR_CODES.validation, {
    field: "body",
    reason: VALIDATION_REASONS.empty,
  });
  assertErrorParams(parseRule(ruleMarkdown({}, "x".repeat(LIMITS.maxBodyLength + 1))), ERROR_CODES.validation, {
    field: "body",
    reason: VALIDATION_REASONS.tooLong,
  });
});

test("deprecated rules may have an empty body while invalid statuses and tags are rejected", () => {
  const deprecated = requireOk(parseRule(ruleMarkdown({ status: "deprecated" }, "")));
  assert.equal(deprecated.status, "deprecated");
  assert.equal(deprecated.body, "");
  assertErrorParams(parseRule(ruleMarkdown({ status: "draft" })), ERROR_CODES.validation, { field: "status" });
  assertErrorParams(parseRule(ruleMarkdown({ tags: "facturacion" })), ERROR_CODES.validation, { field: "tags" });
  assertErrorParams(
    parseRule(ruleMarkdown({ tags: Array.from({ length: LIMITS.maxTags + 1 }, (_, index) => `tag-${index}`) })),
    ERROR_CODES.validation,
    { field: "tags", reason: VALIDATION_REASONS.tooManyItems },
  );
  assertErrorParams(
    parseRule(ruleMarkdown({ scope: ["x".repeat(LIMITS.maxLabelLength + 1)] })),
    ERROR_CODES.validation,
    {
      field: "scope",
      reason: VALIDATION_REASONS.tooLong,
    },
  );
});

test("parseRule accepts CRLF with BOM and ruleToMarkdown emits canonical LF", () => {
  const source = ruleMarkdown();
  const crlf = `\uFEFF${source.replaceAll("\n", "\r\n")}`;
  const fromCrlf = requireOk(parseRule(crlf));
  const fromLf = requireOk(parseRule(source));
  assert.deepEqual(fromCrlf, fromLf);
  const output = ruleToMarkdown(fromCrlf);
  assert.equal(output, ruleToMarkdown(fromLf));
  assert.equal(output.includes("\r"), false);
  assert.equal(output.startsWith("\uFEFF"), false);
});
