import assert from "node:assert/strict";
import test from "node:test";

import { NormaError } from "#core/result.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, VALIDATION_REASONS } from "#core/types.ts";
import { formatError } from "#i18n/index.ts";
import { enrichMcpError } from "#mcp/errors.ts";
import { toMcpErrorResult } from "#mcp/results.ts";

function textOf(locale: "es" | "en-US", error: NormaError): string {
  const result = toMcpErrorResult(locale, error);
  assert.equal(result.isError, true);
  const block = result.content[0];
  assert.ok(block !== undefined && block.type === "text");
  return block.text;
}

function assertActionable(text: string, required: readonly string[]): void {
  for (const fragment of required) {
    assert.ok(text.includes(fragment), `${fragment} missing from ${text}`);
  }
  assert.equal(/\n\s+at /u.test(text), false, text);
}

test("revision_requerida explains the missing review, the next tool and a valid example", () => {
  const error = new NormaError(ERROR_CODES.revisionRequired, {
    [ERROR_PARAM_KEYS.proposalId]: "P-0002",
    [ERROR_PARAM_KEYS.tool]: "norma_approve_proposal",
    [ERROR_PARAM_KEYS.example]:
      '{"proposal_id":"P-0002","approved_by":"Ana Pérez","review_token":"<review_token>","confirm":true}',
  });
  const es = textOf("es", error);
  assert.match(es, /^Error \[revision_requerida\]:/u);
  assertActionable(es, [
    "norma_review_proposal",
    '{"proposal_id":"P-0002"}',
    "norma_approve_proposal",
    "review_token",
    "confirm: true",
    "resumen y el diff",
    '{"proposal_id":"P-0002","approved_by":"Ana Pérez"',
  ]);
  const en = textOf("en-US", error);
  assert.match(en, /^Error \[revision_requerida\]:/u);
  assertActionable(en, [
    "norma_review_proposal",
    '{"proposal_id":"P-0002"}',
    "norma_approve_proposal",
    "review_token",
    "confirm: true",
    "summary and the diff",
    '{"proposal_id":"P-0002","approved_by":"Ana Pérez"',
  ]);
});

test("schema validation errors name the field, tool and valid JSON example", () => {
  const validation = new NormaError(ERROR_CODES.validation, {
    [ERROR_PARAM_KEYS.reason]: VALIDATION_REASONS.invalidField,
    [ERROR_PARAM_KEYS.field]: "rule_id",
    [ERROR_PARAM_KEYS.tool]: "norma_get_rule",
    [ERROR_PARAM_KEYS.example]: '{"rule_id":"REG-FAC-001"}',
  });
  assertActionable(textOf("es", validation), ['campo "rule_id"', "norma_get_rule", '{"rule_id":"REG-FAC-001"}']);
  assertActionable(textOf("en-US", validation), ['the "rule_id" field', "norma_get_rule", '{"rule_id":"REG-FAC-001"}']);
});

test("proposal not found and not pending point to list, review and valid examples", () => {
  const notFound = new NormaError(ERROR_CODES.proposalNotFound, { id: "P-0099" });
  assertActionable(textOf("es", notFound), [
    "norma_list_proposals",
    '{"status":"pending"}',
    '{"proposal_id":"P-0099"}',
  ]);
  assertActionable(textOf("en-US", notFound), [
    "norma_list_proposals",
    '{"status":"pending"}',
    '{"proposal_id":"P-0099"}',
  ]);
  const notPending = new NormaError(ERROR_CODES.proposalNotPending, { id: "P-0001" });
  assertActionable(textOf("es", notPending), ["norma_list_proposals", '{"status":"pending"}', "no se escribió nada"]);
  assertActionable(textOf("en-US", notPending), [
    "norma_list_proposals",
    '{"status":"pending"}',
    "nothing was written",
  ]);
});

test("memory, stale, lock and unavailable errors are actionable in both locales", () => {
  const unreadable = new NormaError(ERROR_CODES.unreadableMemory, {
    count: 1,
    files: "norma/rules/REG-BAD-001.md",
  });
  assertActionable(textOf("es", unreadable), ["norma_check", "`{}`", "REG-BAD-001.md"]);
  assertActionable(textOf("en-US", unreadable), ["norma_check", "`{}`", "REG-BAD-001.md"]);
  const stale = new NormaError(ERROR_CODES.staleProposal, {
    id: "P-0002",
    rule_id: "REG-FAC-001",
    reason: "version_mismatch",
    base_version: 1,
    current_version: 2,
  });
  assertActionable(textOf("es", stale), ["norma_get_rule", '{"rule_id":"REG-FAC-001"}', "norma_propose_change"]);
  assertActionable(textOf("en-US", stale), ["norma_get_rule", '{"rule_id":"REG-FAC-001"}', "norma_propose_change"]);
  const lock = enrichMcpError(new NormaError(ERROR_CODES.lockBusy, { timeout_ms: 250 }), "norma_approve_proposal");
  assertActionable(textOf("es", lock), [
    "250 ms",
    "norma_approve_proposal",
    '{"proposal_id":"P-0001","approved_by":"Ana Pérez"',
    "vuelve a intentarlo",
  ]);
  assertActionable(textOf("en-US", lock), [
    "250 ms",
    "norma_approve_proposal",
    '{"proposal_id":"P-0001","approved_by":"Ana Pérez"',
    "try again",
  ]);
  const unavailable = new NormaError(ERROR_CODES.toolUnavailable, {
    tool: "norma_approve_proposal",
    profile: "no-approve",
  });
  assertActionable(textOf("es", unavailable), [
    "norma_approve_proposal",
    "no-approve",
    "norma_context",
    '{"task":"reglas de facturación"',
  ]);
  assertActionable(textOf("en-US", unavailable), [
    "norma_approve_proposal",
    "no-approve",
    "norma_context",
    '{"task":"billing rules"',
  ]);
  assert.match(formatError("es", stale), /^Error \[propuesta_desactualizada\]:/u);
});
