import assert from "node:assert/strict";
import test from "node:test";

import { serializeFrontmatter } from "#core/frontmatter.ts";
import { parseRule, parseRuleId, validateRelationTargets } from "#core/rules.ts";
import { ERROR_CODES, LIMITS, RELATION_TYPES, VALIDATION_REASONS, type ErrorParams, type RuleId } from "#core/types.ts";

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

function ruleMarkdown(overrides: Readonly<Record<string, unknown>> = {}, body = "Cuerpo de la regla."): string {
  return serializeFrontmatter({ ...BASE_RULE, ...overrides }, body);
}

function assertErrorParams(result: ReturnType<typeof parseRule>, code: string, expected: ErrorParams = {}): void {
  const error = requireErr(result);
  assert.equal(error.code, code);
  for (const [key, value] of Object.entries(expected)) {
    assert.equal(error.params[key], value);
  }
}

test("relations reject invalid shapes and unsupported vocabulary or targets", () => {
  assertErrorParams(parseRule(ruleMarkdown({ relations: "depends_on:REG-X-1" })), ERROR_CODES.invalidRelation, {
    reason: VALIDATION_REASONS.relationsNotList,
  });
  assertErrorParams(parseRule(ruleMarkdown({ relations: ["REG-X-1"] })), ERROR_CODES.invalidRelation, {
    reason: VALIDATION_REASONS.invalidRelationItem,
  });
  assertErrorParams(
    parseRule(ruleMarkdown({ relations: [{ type: "depends_on", target: "REG-X-1", extra: true }] })),
    ERROR_CODES.invalidRelation,
    { reason: VALIDATION_REASONS.invalidRelationItem },
  );
  assertErrorParams(
    parseRule(ruleMarkdown({ relations: [{ type: "blocks", target: "REG-X-1" }] })),
    ERROR_CODES.invalidRelation,
    { reason: VALIDATION_REASONS.unsupportedRelationType, value: "blocks" },
  );
  assertErrorParams(
    parseRule(ruleMarkdown({ relations: [{ type: "depends_on", target: "bad target" }] })),
    ERROR_CODES.invalidRelation,
    { reason: VALIDATION_REASONS.invalidRelationTarget, target: "bad target" },
  );
  const tooMany = Array.from({ length: LIMITS.maxRelations + 1 }, (_, index) => ({
    type: "related_to",
    target: `REG-X-${String(index + 1).padStart(3, "0")}`,
  }));
  assertErrorParams(parseRule(ruleMarkdown({ relations: tooMany })), ERROR_CODES.invalidRelation, {
    reason: VALIDATION_REASONS.tooManyRelations,
  });
});

test("relations reject self-references and duplicate type/target pairs", () => {
  assertErrorParams(
    parseRule(ruleMarkdown({ relations: [{ type: "depends_on", target: "REG-FAC-001" }] })),
    ERROR_CODES.selfReferencingRelation,
    { target: "REG-FAC-001" },
  );
  assertErrorParams(
    parseRule(
      ruleMarkdown({
        relations: [
          { type: "depends_on", target: "REG-X-001" },
          { type: "depends_on", target: "REG-X-001" },
        ],
      }),
    ),
    ERROR_CODES.duplicateRelation,
    { target: "REG-X-001" },
  );
});

test("relations accept all six types, repeated targets with different types and known targets", () => {
  const relations = RELATION_TYPES.map((type) => ({ type, target: "REG-BASE-001" }));
  const existing = new Set<RuleId>([requireOk(parseRuleId("REG-BASE-001"))]);
  const rule = requireOk(parseRule(ruleMarkdown({ relations }), { existingRuleIds: existing }));
  assert.equal(rule.relations.length, 6);
  assert.equal(requireOk(validateRelationTargets(rule.relations, existing)), true);
  const broken = requireErr(validateRelationTargets(rule.relations.slice(0, 1), new Set<RuleId>()));
  assert.equal(broken.code, ERROR_CODES.brokenRelation);
  assert.equal(broken.params["target"], "REG-BASE-001");
  assertErrorParams(
    parseRule(ruleMarkdown({ relations: relations.slice(0, 1) }), { existingRuleIds: new Set<RuleId>() }),
    ERROR_CODES.brokenRelation,
    { target: "REG-BASE-001" },
  );
});
