import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { parseLedgerEntry, sha256Hex, verifyLedgerLines } from "#core/ledger.ts";
import { approveProposal, createProposal, rejectProposal, reviewProposal } from "#core/proposals.ts";
import { ERROR_CODES, ISSUE_CODES, VALIDATION_REASONS } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  proposeAndApprove,
  proposeAndReject,
  readProposalText,
  readRuleText,
  readWorkspaceData,
  sequentialDeps,
  writeRuleText,
} from "./f4-helpers.ts";
import { makeWorkspace, requireErr, requireOk } from "./helpers.ts";

function ledgerLines(paths: Parameters<typeof runCheck>[0]): readonly string[] {
  return readFileSync(paths.ledgerPath, "utf8").trim().split("\n");
}

test("I1: rules only change when a proposal is approved and manual edits appear as drift", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const create = propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-INV-001",
    title: "Invariante",
    owner: "Ventas",
    body: "Contenido aprobado.",
  });
  assert.deepEqual(readWorkspaceData(fixture.paths).rules, {});
  requireOk(approveProposal(fixture.paths, { proposalId: create.id, by: "Ana Pérez" }, sequentialDeps));
  const approvedText = readRuleText(fixture.paths, "REG-INV-001");
  assert.equal(runCheck(fixture.paths).ok, true);
  writeRuleText(fixture.paths, "REG-INV-001.md", `${approvedText}\nCambio manual.\n`);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.errors.map((issue) => issue.code),
    [ISSUE_CODES.alteredRule],
  );
});

test("I2: creating and reviewing proposals never modifies rules or the ledger", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INV-001");
  const before = readWorkspaceData(fixture.paths);
  const update = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-INV-001",
    body: "Contenido propuesto.",
  });
  requireOk(reviewProposal(fixture.paths, { proposalId: update.id }));
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-INV-002",
    title: "Nueva",
    owner: "Ventas",
    body: "Otra regla.",
  });
  const after = readWorkspaceData(fixture.paths);
  assert.deepEqual(after.rules, before.rules);
  assert.equal(after.ledger, before.ledger);
  assert.equal(Object.keys(after.proposals).length, 3);
});

test("I3: every rule has a last approve entry whose rule_sha256 matches its file", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INV-001");
  proposeAndApprove(fixture.paths, {
    kind: "update",
    ruleId: "REG-INV-001",
    body: "Contenido actualizado y aprobado.",
  });
  const approvals = ledgerLines(fixture.paths)
    .map((line) => requireOk(parseLedgerEntry(line)))
    .filter((entry) => entry.action === "approve" && entry.rule_id === "REG-INV-001");
  assert.equal(approvals.length, 2);
  const last = approvals.at(-1);
  const fileText = readRuleText(fixture.paths, "REG-INV-001");
  assert.equal(last?.rule_version, 2);
  assert.equal(last?.rule_sha256, sha256Hex(fileText));
  assert.equal(runCheck(fixture.paths).ok, true);
});

test("I4: rule ids are unique and rule files are named after their id", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INV-001");
  const duplicateRule = requireErr(
    createProposal(
      fixture.paths,
      {
        kind: "create",
        ruleId: "REG-INV-001",
        title: "Repetida",
        owner: "Ventas",
        body: "No debe crearse.",
        author: "tester",
      },
      sequentialDeps,
    ),
  );
  assert.equal(duplicateRule.code, ERROR_CODES.idConflict);
  writeRuleText(fixture.paths, "COPY.md", readRuleText(fixture.paths, "REG-INV-001"));
  const report = runCheck(fixture.paths);
  const reportCodes = new Set(report.errors.map((issue) => issue.code));
  assert.ok(reportCodes.has(ISSUE_CODES.duplicateId));
  assert.ok(reportCodes.has(ISSUE_CODES.fileNameMismatch));
});

test("I5: decided proposals and ledger entries correspond one to one with the same state", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const approved = createApprovedRule(fixture.paths, "REG-INV-001");
  const rejected = proposeAndReject(fixture.paths, {
    kind: "create",
    ruleId: "REG-INV-002",
    title: "Rechazada",
    owner: "Ventas",
    body: "No se aprueba.",
  });
  const entries = ledgerLines(fixture.paths).map((line) => requireOk(parseLedgerEntry(line)));
  assert.deepEqual(
    entries.map((entry) => [entry.action, entry.proposal_id]),
    [
      ["approve", approved.proposal.id],
      ["reject", rejected.proposal.id],
    ],
  );
  assert.equal(runCheck(fixture.paths).ok, true);
  assert.equal(readProposalText(fixture.paths, approved.proposal.id).includes("status: approved"), true);
  assert.equal(readProposalText(fixture.paths, rejected.proposal.id).includes("status: rejected"), true);
});

test("I6: the ledger keeps consecutive sequence numbers and an intact hash chain", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INV-001");
  proposeAndReject(fixture.paths, {
    kind: "create",
    ruleId: "REG-INV-002",
    title: "Rechazada",
    owner: "Ventas",
    body: "No se aprueba.",
  });
  proposeAndApprove(fixture.paths, {
    kind: "update",
    ruleId: "REG-INV-001",
    body: "Contenido actualizado.",
  });
  const lines = ledgerLines(fixture.paths);
  const verification = verifyLedgerLines(lines);
  assert.equal(verification.ok, true);
  assert.deepEqual(
    verification.entries.map((entry) => entry.seq),
    [1, 2, 3],
  );
  for (const [index, entry] of verification.entries.entries()) {
    assert.equal(entry.prev_hash, index === 0 ? "0".repeat(64) : verification.entries[index - 1]?.hash);
  }
  assert.equal(runCheck(fixture.paths).ok, true);
});

test("I7: a deprecated rule never returns to active", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INV-001");
  const pendingUpdate = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-INV-001",
    body: "Cambio pendiente.",
  });
  proposeAndApprove(fixture.paths, { kind: "deprecate", ruleId: "REG-INV-001", body: "Baja." });
  const before = readWorkspaceData(fixture.paths);
  const stale = requireErr(
    approveProposal(fixture.paths, { proposalId: pendingUpdate.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(stale.code, ERROR_CODES.validation);
  assert.equal(stale.params["reason"], VALIDATION_REASONS.ruleNotActive);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
  assert.match(readRuleText(fixture.paths, "REG-INV-001"), /status: deprecated/u);
  const newUpdate = requireErr(
    createProposal(
      fixture.paths,
      { kind: "update", ruleId: "REG-INV-001", body: "Otra vez.", author: "tester" },
      sequentialDeps,
    ),
  );
  assert.equal(newUpdate.params["reason"], VALIDATION_REASONS.ruleNotActive);
});

test("I8: approved and rejected proposal states are terminal", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const approved = createApprovedRule(fixture.paths, "REG-INV-001");
  const rejected = proposeAndReject(fixture.paths, {
    kind: "create",
    ruleId: "REG-INV-002",
    title: "Rechazada",
    owner: "Ventas",
    body: "No se aprueba.",
  });
  const before = readWorkspaceData(fixture.paths);
  const approveAgain = requireErr(
    approveProposal(fixture.paths, { proposalId: approved.proposal.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(approveAgain.code, ERROR_CODES.proposalNotPending);
  const rejectApproved = requireErr(
    rejectProposal(fixture.paths, { proposalId: approved.proposal.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(rejectApproved.code, ERROR_CODES.proposalNotPending);
  const rejectAgain = requireErr(
    rejectProposal(fixture.paths, { proposalId: rejected.proposal.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(rejectAgain.code, ERROR_CODES.proposalNotPending);
  const approveRejected = requireErr(
    approveProposal(fixture.paths, { proposalId: rejected.proposal.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(approveRejected.code, ERROR_CODES.proposalNotPending);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});

test("I9: relations keep valid types, existing targets and no self references or duplicates", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-BASE-001");
  const created = proposeAndApprove(fixture.paths, {
    kind: "create",
    ruleId: "REG-USE-001",
    title: "Dependiente",
    owner: "Ventas",
    relations: [{ type: "depends_on", target: "REG-BASE-001" }],
    body: "Depende de la base.",
  });
  assert.equal(created.result.ruleVersion, 1);
  const valid = readRuleText(fixture.paths, "REG-USE-001");
  assert.match(valid, /relations:\n\s+- type: depends_on\n\s+target: REG-BASE-001/u);
  const cases = [
    { relations: [{ type: "blocks", target: "REG-BASE-001" }], code: ERROR_CODES.invalidRelation },
    { relations: [{ type: "depends_on", target: "REG-MISSING-001" }], code: ERROR_CODES.brokenRelation },
    { relations: [{ type: "related_to", target: "REG-NEW-001" }], code: ERROR_CODES.selfReferencingRelation },
    {
      relations: [
        { type: "depends_on", target: "REG-BASE-001" },
        { type: "depends_on", target: "REG-BASE-001" },
      ],
      code: ERROR_CODES.duplicateRelation,
    },
  ] as const;
  for (const relationCase of cases) {
    const error = requireErr(
      createProposal(
        fixture.paths,
        {
          kind: "create",
          ruleId: "REG-NEW-001",
          title: "Nueva",
          owner: "Ventas",
          body: "Contenido.",
          relations: relationCase.relations,
          author: "tester",
        },
        sequentialDeps,
      ),
    );
    assert.equal(error.code, relationCase.code);
  }
});
