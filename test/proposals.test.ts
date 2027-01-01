import assert from "node:assert/strict";
import test from "node:test";

import { serializeFrontmatter } from "#core/frontmatter.ts";
import { parseProposal, parseRuleId, proposalToMarkdown } from "#core/rules.ts";
import { ERROR_CODES, LIMITS, VALIDATION_REASONS, type ErrorParams, type Proposal, type RuleId } from "#core/types.ts";

import { requireErr, requireOk } from "./helpers.ts";

const BASE_PROPOSAL: Readonly<Record<string, unknown>> = {
  id: "P-0001",
  kind: "create",
  status: "pending",
  rule_id: "REG-DESC-001",
  title: "Descuento máximo por pedido",
  author: "agente-opencode",
  created_at: "2027-01-01T05:10:00.000Z",
  owner: "Ventas",
  tags: ["descuentos"],
  scope: ["ventas"],
  rationale: "El equipo comercial pidió dejar explícito el límite.",
};

function proposalMarkdown(
  overrides: Readonly<Record<string, unknown>> = {},
  body = "El descuento manual máximo por pedido es del 15 % sobre el subtotal.",
): string {
  return serializeFrontmatter({ ...BASE_PROPOSAL, ...overrides }, body);
}

function proposalWithout(field: string): string {
  const entries = Object.entries(BASE_PROPOSAL).filter(([key]) => key !== field);
  return serializeFrontmatter(Object.fromEntries(entries), "Cuerpo de la propuesta.");
}

function assertProposalError(result: ReturnType<typeof parseProposal>, code: string, expected: ErrorParams = {}): void {
  const error = requireErr(result);
  assert.equal(error.code, code);
  for (const [key, value] of Object.entries(expected)) {
    assert.equal(error.params[key], value);
  }
}

function frontmatterKeys(markdown: string): readonly string[] {
  return (markdown.split("---\n")[1] ?? "")
    .split("\n")
    .filter((line) => line.length > 0 && !line.startsWith(" ") && !line.startsWith("- "))
    .map((line) => line.split(":")[0] ?? "");
}

test("parseProposal reads the documented create example", () => {
  const source = `---
id: P-0001
kind: create
status: pending
rule_id: REG-DESC-001
title: Descuento máximo por pedido
author: agente-opencode
created_at: "2027-01-01T05:10:00.000Z"
owner: Ventas
tags:
  - descuentos
scope:
  - ventas
rationale: El equipo comercial pidió dejar explícito el límite de descuento.
---

El descuento manual máximo por pedido es del 15 % sobre el subtotal.

Los descuentos superiores requieren aprobación de dirección comercial.
`;
  const proposal = requireOk(parseProposal(source));
  assert.equal(proposal.id, "P-0001");
  assert.equal(proposal.kind, "create");
  assert.equal(proposal.status, "pending");
  assert.equal(proposal.rule_id, "REG-DESC-001");
  assert.equal(proposal.title, "Descuento máximo por pedido");
  assert.equal(proposal.author, "agente-opencode");
  assert.equal(proposal.created_at, "2027-01-01T05:10:00.000Z");
  assert.equal(proposal.owner, "Ventas");
  assert.deepEqual(proposal.tags, ["descuentos"]);
  assert.deepEqual(proposal.scope, ["ventas"]);
  assert.equal(proposal.relations, undefined);
  assert.equal(
    proposal.body,
    "El descuento manual máximo por pedido es del 15 % sobre el subtotal.\n\nLos descuentos superiores requieren aprobación de dirección comercial.",
  );
});

test("proposal serialization follows the fixed key order and roundtrips", () => {
  const proposal = requireOk(
    parseProposal(
      proposalMarkdown({
        relations: [{ type: "exception_to", target: "REG-OFFER-001" }],
        source: "Manual comercial",
        zeta: "final",
        alpha: "primero",
      }),
    ),
  );
  const markdown = proposalToMarkdown(proposal);
  assert.deepEqual(frontmatterKeys(markdown), [
    "id",
    "kind",
    "status",
    "rule_id",
    "title",
    "author",
    "created_at",
    "owner",
    "tags",
    "scope",
    "relations",
    "source",
    "rationale",
    "alpha",
    "zeta",
  ]);
  assert.equal(markdown.includes("\r"), false);
  assert.deepEqual(requireOk(parseProposal(markdown)), proposal);
});

test("update proposals keep omitted fields absent and preserve an explicit empty relations list", () => {
  const baseEntries = Object.entries(BASE_PROPOSAL).filter(
    ([key]) => key !== "owner" && key !== "tags" && key !== "scope" && key !== "rationale",
  );
  const markdown = serializeFrontmatter(
    { ...Object.fromEntries(baseEntries), kind: "update", title: "Descuento actualizado", relations: [] },
    "Durante campañas autorizadas el máximo sube al 25 %.",
  );
  const proposal = requireOk(parseProposal(markdown));
  assert.equal(proposal.kind, "update");
  assert.equal(proposal.owner, undefined);
  assert.equal(proposal.tags, undefined);
  assert.equal(proposal.scope, undefined);
  assert.deepEqual(proposal.relations, []);
  const serialized = proposalToMarkdown(proposal);
  assert.match(serialized, /\nrelations: \[\]\n/u);
  assert.deepEqual(requireOk(parseProposal(serialized)), proposal);
});

test("deprecate proposals may have an empty body and omitted metadata", () => {
  const entries = Object.entries(BASE_PROPOSAL).filter(
    ([key]) => key !== "owner" && key !== "tags" && key !== "scope" && key !== "rationale",
  );
  const markdown = serializeFrontmatter(
    { ...Object.fromEntries(entries), kind: "deprecate", title: "Regla obsoleta" },
    "",
  );
  const proposal = requireOk(parseProposal(markdown));
  assert.equal(proposal.kind, "deprecate");
  assert.equal(proposal.body, "");
  assert.equal(proposal.owner, undefined);
  assert.deepEqual(requireOk(parseProposal(proposalToMarkdown(proposal))), proposal);
});

test("parseProposal validates identity, required text, timestamps and create-only owner", () => {
  assertProposalError(parseProposal(proposalMarkdown({ id: "P-01" })), ERROR_CODES.validation, {
    reason: VALIDATION_REASONS.invalidProposalId,
  });
  assertProposalError(parseProposal(proposalMarkdown({ rule_id: "bad" })), ERROR_CODES.validation, {
    reason: VALIDATION_REASONS.invalidRuleId,
  });
  assertProposalError(parseProposal(proposalWithout("title")), ERROR_CODES.validation, { field: "title" });
  assertProposalError(parseProposal(proposalMarkdown({ title: "" })), ERROR_CODES.validation, {
    field: "title",
    reason: VALIDATION_REASONS.empty,
  });
  assertProposalError(parseProposal(proposalMarkdown({ author: " " })), ERROR_CODES.validation, { field: "author" });
  assertProposalError(parseProposal(proposalMarkdown({ created_at: "2027-01-01" })), ERROR_CODES.validation, {
    field: "created_at",
    reason: VALIDATION_REASONS.invalidTimestamp,
  });
  assertProposalError(parseProposal(proposalWithout("owner")), ERROR_CODES.validation, {
    field: "owner",
    reason: VALIDATION_REASONS.empty,
  });
  assertProposalError(
    parseProposal(proposalMarkdown({ owner: "x".repeat(LIMITS.maxOwnerLength + 1) })),
    ERROR_CODES.validation,
    {
      field: "owner",
    },
  );
  assertProposalError(parseProposal(proposalMarkdown({}, "  ")), ERROR_CODES.validation, {
    field: "body",
    reason: VALIDATION_REASONS.empty,
  });
  assertProposalError(
    parseProposal(proposalMarkdown({}, "x".repeat(LIMITS.maxBodyLength + 1))),
    ERROR_CODES.validation,
    {
      field: "body",
      reason: VALIDATION_REASONS.tooLong,
    },
  );
});

test("parseProposal validates optional text limits and decision field consistency", () => {
  assertProposalError(
    parseProposal(proposalMarkdown({ source: "x".repeat(LIMITS.maxSourceLength + 1) })),
    ERROR_CODES.validation,
    { field: "source" },
  );
  assertProposalError(
    parseProposal(proposalMarkdown({ rationale: "x".repeat(LIMITS.maxRationaleLength + 1) })),
    ERROR_CODES.validation,
    {
      field: "rationale",
    },
  );
  assertProposalError(
    parseProposal(proposalMarkdown({ decision_note: "x".repeat(LIMITS.maxDecisionNoteLength + 1) })),
    ERROR_CODES.validation,
    {
      field: "decision_note",
    },
  );
  assertProposalError(parseProposal(proposalMarkdown({ decided_by: "Ronald" })), ERROR_CODES.validation, {
    field: "decided_by",
  });
  assertProposalError(parseProposal(proposalMarkdown({ status: "approved" })), ERROR_CODES.validation, {
    field: "decided_by",
    reason: VALIDATION_REASONS.empty,
  });
  assertProposalError(
    parseProposal(proposalMarkdown({ status: "rejected", decided_by: "Ronald" })),
    ERROR_CODES.validation,
    { field: "decided_at", reason: VALIDATION_REASONS.empty },
  );
  const decided = requireOk(
    parseProposal(
      proposalMarkdown({
        status: "rejected",
        decided_by: "Ronald",
        decided_at: "2027-01-02T10:00:00.000Z",
        decision_note: "Falta aprobación de dirección",
      }),
    ),
  );
  assert.equal(decided.status, "rejected");
  assert.equal(decided.decided_by, "Ronald");
  assert.equal(decided.decision_note, "Falta aprobación de dirección");
  assert.deepEqual(requireOk(parseProposal(proposalToMarkdown(decided))), decided);
});

test("parseProposal normalizes optional lists and validates relations with target context", () => {
  const proposal = requireOk(
    parseProposal(
      proposalMarkdown({
        tags: [" Descuentos ", "descuentos", "", "Campaña"],
        scope: ["Ventas", "ventas"],
        relations: [
          { type: "depends_on", target: "REG-BASE-001" },
          { type: "related_to", target: "REG-OTHER-001" },
        ],
      }),
    ),
  );
  assert.deepEqual(proposal.tags, ["Descuentos", "Campaña"]);
  assert.deepEqual(proposal.scope, ["Ventas"]);
  assert.equal(proposal.relations?.length, 2);

  const existing = new Set<RuleId>([requireOk(parseRuleId("REG-BASE-001")), requireOk(parseRuleId("REG-OTHER-001"))]);
  assert.equal(parseProposal(proposalToMarkdown(proposal), { existingRuleIds: existing }).ok, true);
  assertProposalError(
    parseProposal(proposalToMarkdown(proposal), { existingRuleIds: new Set<RuleId>() }),
    ERROR_CODES.brokenRelation,
    { target: "REG-BASE-001" },
  );
  assertProposalError(
    parseProposal(proposalMarkdown({ relations: [{ type: "related_to", target: "REG-DESC-001" }] })),
    ERROR_CODES.selfReferencingRelation,
    { target: "REG-DESC-001" },
  );
  assertProposalError(
    parseProposal(
      proposalMarkdown({
        relations: [
          { type: "related_to", target: "REG-BASE-001" },
          { type: "related_to", target: "REG-BASE-001" },
        ],
      }),
    ),
    ERROR_CODES.duplicateRelation,
    { target: "REG-BASE-001" },
  );
});

test("parseProposal preserves unknown fields and accepts CRLF with BOM", () => {
  const source = proposalMarkdown({ zeta: 1, alpha: "dos" });
  const proposal: Proposal = requireOk(parseProposal(source));
  assert.deepEqual(proposal.extra, { alpha: "dos", zeta: 1 });
  const crlf = `\uFEFF${source.replaceAll("\n", "\r\n")}`;
  assert.deepEqual(requireOk(parseProposal(crlf)), proposal);
  const output = proposalToMarkdown(proposal);
  assert.equal(output.includes("\r"), false);
  assert.equal(output.startsWith("\uFEFF"), false);
  assert.deepEqual(frontmatterKeys(output).slice(-2), ["alpha", "zeta"]);
});
