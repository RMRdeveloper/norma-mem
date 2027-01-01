import assert from "node:assert/strict";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { parseLedgerEntry } from "#core/ledger.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { rejectProposal } from "#core/proposals.ts";
import { ERROR_CODES, VALIDATION_REASONS } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  proposeAndReject,
  readProposalText,
  readRuleText,
  readWorkspaceData,
  sequentialDeps,
} from "./f4-helpers.ts";
import { FIXED_NOW_ISO, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

function ledgerEntries(paths: Parameters<typeof rejectProposal>[0]): readonly ReturnType<typeof parseLedgerEntry>[] {
  const hex = readWorkspaceData(paths).ledger;
  const text = Buffer.from(hex, "hex").toString("utf8");
  return text
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => parseLedgerEntry(line));
}

test("rejectProposal records a reject entry with its reason and never creates or edits rules", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const proposal = propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-REJ-001",
    title: "Regla rechazada",
    owner: "Ventas",
    body: "Contenido propuesto.",
  });
  const before = readWorkspaceData(fixture.paths);
  const result = requireOk(
    rejectProposal(
      fixture.paths,
      { proposalId: proposal.id, by: "Ana Pérez", reason: "Falta aprobación de dirección" },
      sequentialDeps,
    ),
  );
  assert.equal(result.proposalId, "P-0001");
  assert.equal(result.status, "rejected");
  assert.equal(result.ruleId, "REG-REJ-001");
  assert.equal(result.ledgerSeq, 1);
  assert.equal(result.decidedAt, FIXED_NOW_ISO);
  const after = readWorkspaceData(fixture.paths);
  assert.deepEqual(after.rules, {});
  assert.deepEqual(after.rules, before.rules);
  const [entryResult] = ledgerEntries(fixture.paths);
  assert.ok(entryResult?.ok);
  const entry = entryResult.value;
  assert.equal(entry.action, "reject");
  assert.equal(entry.kind, "create");
  assert.equal(entry.proposal_id, "P-0001");
  assert.equal(entry.rule_id, "REG-REJ-001");
  assert.equal(entry.by, "Ana Pérez");
  assert.equal(entry.note, "Falta aprobación de dirección");
  assert.equal(Object.hasOwn(entry, "rule_version"), false);
  assert.equal(Object.hasOwn(entry, "rule_sha256"), false);
  const decided = requireOk(parseProposal(readProposalText(fixture.paths, "P-0001")));
  assert.equal(decided.status, "rejected");
  assert.equal(decided.decided_by, "Ana Pérez");
  assert.equal(decided.decided_at, FIXED_NOW_ISO);
  assert.equal(decided.decision_note, "Falta aprobación de dirección");
});

test("a rejected proposal leaves check clean with the expected statistics", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  proposeAndReject(fixture.paths, {
    kind: "create",
    ruleId: "REG-REJ-001",
    title: "Regla rechazada",
    owner: "Ventas",
    body: "Contenido propuesto.",
  });
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.stats, {
    rules: 0,
    active: 0,
    deprecated: 0,
    proposals: 1,
    pending: 0,
    ledger_entries: 1,
  });
});

test("rejectProposal omits empty reasons from both the ledger and the proposal", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  proposeAndReject(
    fixture.paths,
    { kind: "create", ruleId: "REG-REJ-002", title: "Otra", owner: "Ventas", body: "Contenido." },
    "   ",
  );
  const [entryResult] = ledgerEntries(fixture.paths);
  assert.ok(entryResult?.ok);
  assert.equal(Object.hasOwn(entryResult.value, "note"), false);
  const decided = requireOk(parseProposal(readProposalText(fixture.paths, "P-0001")));
  assert.equal(decided.status, "rejected");
  assert.equal(decided.decision_note, undefined);
  assert.equal(runCheck(fixture.paths).ok, true);
});

test("rejectProposal for an update leaves the canonical rule byte-identical and chains the ledger", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const ruleBefore = readRuleText(fixture.paths, "REG-FAC-001");
  const proposal = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-FAC-001",
    body: "Las facturas se emiten el primer día hábil.",
  });
  const result = requireOk(
    rejectProposal(
      fixture.paths,
      { proposalId: proposal.id, by: "Luis Gómez", reason: "No aprobado por finanzas" },
      sequentialDeps,
    ),
  );
  assert.equal(result.status, "rejected");
  assert.equal(result.ledgerSeq, 2);
  assert.equal(readRuleText(fixture.paths, "REG-FAC-001"), ruleBefore);
  const entries = ledgerEntries(fixture.paths);
  assert.equal(entries.length, 2);
  const first = entries[0];
  const second = entries[1];
  assert.ok(first?.ok && second?.ok);
  assert.equal(second.value.prev_hash, first.value.hash);
  assert.equal(second.value.action, "reject");
  assert.equal(second.value.kind, "update");
  assert.equal(second.value.rule_version, undefined);
  assert.equal(second.value.rule_sha256, undefined);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, true);
  assert.deepEqual(report.stats, {
    rules: 1,
    active: 1,
    deprecated: 0,
    proposals: 2,
    pending: 0,
    ledger_entries: 2,
  });
});

test("rejectProposal rejects missing, malformed and already-decided proposals without writing", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const missing = requireErr(rejectProposal(fixture.paths, { proposalId: "P-9999", by: "Ana Pérez" }, sequentialDeps));
  assert.equal(missing.code, ERROR_CODES.proposalNotFound);
  const malformed = requireErr(rejectProposal(fixture.paths, { proposalId: "P-1", by: "Ana Pérez" }, sequentialDeps));
  assert.equal(malformed.code, ERROR_CODES.validation);
  assert.equal(malformed.params["reason"], VALIDATION_REASONS.invalidProposalId);

  proposeAndReject(fixture.paths, {
    kind: "create",
    ruleId: "REG-REJ-003",
    title: "Rechazada",
    owner: "Ventas",
    body: "Contenido.",
  });
  const before = readWorkspaceData(fixture.paths);
  const repeated = requireErr(
    rejectProposal(fixture.paths, { proposalId: "P-0001", by: "Otra Persona", reason: "Otra vez" }, sequentialDeps),
  );
  assert.equal(repeated.code, ERROR_CODES.proposalNotPending);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});

test("rejectProposal validates the actor and reason limits", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-REJ-004",
    title: "Validación",
    owner: "Ventas",
    body: "Contenido.",
  });
  const before = readWorkspaceData(fixture.paths);
  const emptyActor = requireErr(rejectProposal(fixture.paths, { proposalId: "P-0001", by: "" }, sequentialDeps));
  assert.equal(emptyActor.code, ERROR_CODES.validation);
  assert.equal(emptyActor.params["field"], "by");
  assert.equal(emptyActor.params["reason"], VALIDATION_REASONS.empty);
  const longReason = requireErr(
    rejectProposal(fixture.paths, { proposalId: "P-0001", by: "Ana Pérez", reason: "x".repeat(2001) }, sequentialDeps),
  );
  assert.equal(longReason.code, ERROR_CODES.validation);
  assert.equal(longReason.params["field"], "decision_note");
  assert.equal(longReason.params["reason"], VALIDATION_REASONS.tooLong);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});
