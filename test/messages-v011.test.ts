import assert from "node:assert/strict";
import test from "node:test";

import { makeIssue } from "#core/check-report.ts";
import { STALE_REASONS } from "#core/reasons.ts";
import { NormaError } from "#core/result.ts";
import { ERROR_CODES, ISSUE_CODES } from "#core/types.ts";
import { formatError, formatIssue } from "#i18n/index.ts";

test("stale proposal messages are actionable in Spanish and English", () => {
  const baseHash = "a".repeat(64);
  const currentHash = "b".repeat(64);
  const versionMismatch = new NormaError(ERROR_CODES.staleProposal, {
    id: "P-0002",
    reason: STALE_REASONS.versionMismatch,
    base_version: 1,
    base_sha256: baseHash,
    current_version: 2,
    current_sha256: currentHash,
  });
  const spanish = formatError("es", versionMismatch);
  const english = formatError("en-US", versionMismatch);
  assert.match(spanish, /^Error \[propuesta_desactualizada\]: La propuesta P-0002 está desactualizada/u);
  assert.match(spanish, /v2 y la propuesta se creó sobre v1/u);
  assert.match(
    spanish,
    /No se aplicó nada; llama a `norma_get_rule` con `\{"rule_id":"REG-FAC-001"\}` para revisar la regla actual y crea una nueva propuesta con `norma_propose_change`\.$/u,
  );
  assert.match(english, /^Error \[propuesta_desactualizada\]: Proposal P-0002 is stale/u);
  assert.match(english, /v2 and the proposal was created against v1/u);
  assert.match(
    english,
    /Nothing was applied; call `norma_get_rule` with `\{"rule_id":"REG-FAC-001"\}` to review the current rule and create a new proposal with `norma_propose_change`\.$/u,
  );
  const baseMissing = new NormaError(ERROR_CODES.staleProposal, {
    id: "P-0003",
    reason: STALE_REASONS.baseMissing,
    current_version: 1,
    current_sha256: currentHash,
  });
  assert.match(formatError("es", baseMissing), /no guarda base_version\/base_sha256/u);
  assert.match(formatError("en-US", baseMissing), /has no base_version\/base_sha256/u);
  const contentMismatch = new NormaError(ERROR_CODES.staleProposal, {
    id: "P-0004",
    reason: STALE_REASONS.contentMismatch,
    base_version: 1,
    base_sha256: baseHash,
    current_version: 1,
    current_sha256: currentHash,
  });
  assert.match(formatError("es", contentMismatch), /ya no coincide con el hash base/u);
  assert.match(formatError("en-US", contentMismatch), /no longer matches the proposal's base hash/u);
});

test("lock busy messages explain the timeout and next step in both locales", () => {
  const error = new NormaError(ERROR_CODES.lockBusy, { timeout_ms: 250 });
  const spanish = formatError("es", error);
  const english = formatError("en-US", error);
  assert.match(spanish, /^Error \[bloqueo_ocupado\]: Otro proceso está modificando la memoria/u);
  assert.match(spanish, /no se obtuvo en 250 ms\. No se escribió nada; espera a que termine la otra decisión/u);
  assert.match(english, /^Error \[bloqueo_ocupado\]: Another process is modifying the memory/u);
  assert.match(english, /within 250 ms\. Nothing was written; wait for the other decision to finish/u);
});

test("unreadable memory messages list the files and point to norma check in both locales", () => {
  const error = new NormaError(ERROR_CODES.unreadableMemory, {
    count: 2,
    files: "norma/rules/REG-BAD-001.md, norma/proposals/P-0002.md",
  });
  const spanish = formatError("es", error);
  const english = formatError("en-US", error);
  assert.match(spanish, /^Error \[memoria_ilegible\]: La memoria tiene 2 archivo\(s\)/u);
  assert.match(spanish, /norma\/rules\/REG-BAD-001\.md, norma\/proposals\/P-0002\.md/u);
  assert.match(spanish, /No se devuelven resultados parciales ni se escribe nada; ejecuta `norma check`/u);
  assert.match(spanish, /repara esos archivos\.$/u);
  assert.match(english, /^Error \[memoria_ilegible\]: The memory has 2 unreadable rule or proposal file\(s\)/u);
  assert.match(english, /norma\/rules\/REG-BAD-001\.md, norma\/proposals\/P-0002\.md/u);
  assert.match(english, /No partial results are returned and nothing is written; run `norma check`/u);
  assert.match(english, /repair those files\.$/u);
});

test("pending decision issues report the reason in both locales", () => {
  const issue = makeIssue({
    code: ISSUE_CODES.pendingDecision,
    params: { reason: ERROR_CODES.internal },
  });
  const spanish = formatIssue("es", issue);
  const english = formatIssue("en-US", issue);
  assert.match(spanish, /^ERROR \[decision_pendiente\]: No se pudo recuperar una decisión pendiente \(interno\)/u);
  assert.match(spanish, /Revisa norma\/\.decision-pending\.json y el bloqueo de decisión/u);
  assert.match(english, /^ERROR \[decision_pendiente\]: A pending decision could not be recovered \(interno\)/u);
  assert.match(english, /Inspect norma\/\.decision-pending\.json and the decision lock/u);
});
