import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { serializeFrontmatter } from "#core/frontmatter.ts";
import { buildLedgerEntry, parseLedgerEntry, serializeLedgerEntry, sha256Hex } from "#core/ledger.ts";
import { CHECK_REASONS } from "#core/reasons.ts";
import { appendLedgerLine } from "#core/store.ts";
import { ISSUE_CODES, type IssueCode } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  proposeAndApprove,
  readProposalText,
  readRuleText,
  writeProposalText,
} from "./f4-helpers.ts";
import { FIXED_NOW_ISO, makeWorkspace, requireOk, seedProposal } from "./helpers.ts";

function codes(report: { readonly errors: readonly { readonly code: IssueCode }[] }): readonly IssueCode[] {
  return report.errors.map((issue) => issue.code);
}

function pendingCreate(id: string, ruleId: string) {
  return serializeFrontmatter(
    {
      id,
      kind: "create",
      status: "pending",
      rule_id: ruleId,
      title: "Propuesta sembrada",
      author: "tester",
      created_at: FIXED_NOW_ISO,
      owner: "Ventas",
    },
    "Contenido sembrado.",
  );
}

function pendingUpdate(id: string, ruleId: string, kind = "update") {
  return serializeFrontmatter(
    {
      id,
      kind,
      status: "pending",
      rule_id: ruleId,
      title: "Propuesta sembrada",
      author: "tester",
      created_at: FIXED_NOW_ISO,
    },
    "Contenido actualizado sembrado.",
  );
}

test("check reports propuesta_invalida for malformed proposals and filename mismatches", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  writeProposalText(fixture.paths, "P-0001.md", "sin frontmatter");
  const malformed = runCheck(fixture.paths);
  assert.equal(malformed.ok, false);
  assert.deepEqual(codes(malformed), [ISSUE_CODES.invalidProposal]);
  assert.equal(malformed.errors[0]?.file, "norma/proposals/P-0001.md");

  rmSync(join(fixture.paths.proposalsDir, "P-0001.md"));
  writeProposalText(fixture.paths, "P-0002.md", pendingCreate("P-0001", "REG-NEW-001"));
  const mismatched = runCheck(fixture.paths);
  assert.equal(mismatched.ok, false);
  assert.deepEqual(codes(mismatched), [ISSUE_CODES.invalidProposal]);
  assert.equal(mismatched.errors[0]?.params["reason"], CHECK_REASONS.fileName);
  assert.equal(mismatched.errors[0]?.params["id"], "P-0001");
  assert.equal(mismatched.errors[0]?.params["expected"], "P-0001.md");
  assert.equal(mismatched.errors[0]?.params["actual"], "P-0002.md");
  assert.equal(mismatched.stats.pending, 1);
});

test("check reports propuesta_pendiente_obsoleta for stale creates and updates", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  seedProposal(fixture.paths, pendingCreate("P-0002", "REG-FAC-001"));
  seedProposal(fixture.paths, pendingUpdate("P-0003", "REG-GHOST-001"));
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.stalePendingProposal, ISSUE_CODES.stalePendingProposal]);
  assert.equal(report.errors[0]?.params["proposal_id"], "P-0002");
  assert.equal(report.errors[0]?.params["reason"], CHECK_REASONS.ruleExists);
  assert.equal(report.errors[1]?.params["proposal_id"], "P-0003");
  assert.equal(report.errors[1]?.params["reason"], CHECK_REASONS.ruleMissing);
});

test("check reports propuesta_pendiente_obsoleta for updates and deprecates of inactive rules", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-OLD-001");
  proposeAndApprove(fixture.paths, { kind: "deprecate", ruleId: "REG-OLD-001", body: "Baja." });
  seedProposal(fixture.paths, pendingUpdate("P-0003", "REG-OLD-001"));
  seedProposal(fixture.paths, pendingUpdate("P-0004", "REG-OLD-001", "deprecate"));
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.stalePendingProposal, ISSUE_CODES.stalePendingProposal]);
  for (const issue of report.errors) {
    assert.equal(issue.params["reason"], CHECK_REASONS.ruleNotActive);
    assert.equal(issue.params["rule_id"], "REG-OLD-001");
  }
});

test("check reports propuesta_duplicada for every pending create of the same rule", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-DUP-001",
    title: "Duplicada",
    owner: "Ventas",
    body: "Primera propuesta.",
  });
  seedProposal(fixture.paths, pendingCreate("P-0002", "REG-DUP-001"));
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.duplicateProposal, ISSUE_CODES.duplicateProposal]);
  assert.deepEqual(
    report.errors.map((issue) => [issue.params["proposal_id"], issue.params["rule_id"]]),
    [
      ["P-0001", "REG-DUP-001"],
      ["P-0002", "REG-DUP-001"],
    ],
  );
  assert.equal(report.stats.pending, 2);
});

test("check reports propuesta_sin_decision for approved and rejected proposals without ledger entries", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  for (const status of ["approved", "rejected"] as const) {
    seedProposal(
      fixture.paths,
      serializeFrontmatter(
        {
          id: "P-0001",
          kind: "create",
          status,
          rule_id: "REG-SIN-001",
          title: "Sin decisión",
          author: "tester",
          created_at: FIXED_NOW_ISO,
          owner: "Ventas",
          decided_by: "Ana Pérez",
          decided_at: FIXED_NOW_ISO,
        },
        "Contenido.",
      ),
    );
    const report = runCheck(fixture.paths);
    assert.equal(report.ok, false, status);
    assert.deepEqual(codes(report), [ISSUE_CODES.proposalWithoutDecision], status);
    assert.equal(report.errors[0]?.params["proposal_id"], "P-0001");
    assert.equal(report.errors[0]?.params["status"], status);
  }
});

test("check reports decision_sin_propuesta for missing, mismatched and duplicated decisions", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  rmSync(join(fixture.paths.proposalsDir, "P-0001.md"));
  const missing = runCheck(fixture.paths);
  assert.deepEqual(codes(missing), [ISSUE_CODES.decisionWithoutProposal]);
  assert.equal(missing.errors[0]?.params["reason"], CHECK_REASONS.missing);
  assert.equal(missing.errors[0]?.params["proposal_id"], "P-0001");
  assert.equal(missing.errors[0]?.file, "norma/ledger.jsonl");
});

test("check reports decision_sin_propuesta when the proposal status or content disagrees with the ledger", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const original = readProposalText(fixture.paths, "P-0001");
  writeProposalText(fixture.paths, "P-0001.md", original.replace("status: approved", "status: rejected"));
  const mismatch = runCheck(fixture.paths);
  assert.equal(mismatch.ok, false);
  assert.ok(codes(mismatch).includes(ISSUE_CODES.proposalWithoutDecision));
  const decision = mismatch.errors.find((issue) => issue.code === ISSUE_CODES.decisionWithoutProposal);
  assert.equal(decision?.params["reason"], CHECK_REASONS.statusMismatch);
  assert.equal(decision?.params["expected"], "approved");
  assert.equal(decision?.params["actual"], "rejected");

  writeProposalText(fixture.paths, "P-0001.md", original.replace("rule_id: REG-FAC-001", "rule_id: REG-OTHER-001"));
  const contentMismatch = runCheck(fixture.paths);
  const contentIssue = contentMismatch.errors.find((issue) => issue.code === ISSUE_CODES.decisionWithoutProposal);
  assert.equal(contentIssue?.params["reason"], CHECK_REASONS.contentMismatch);
});

test("check reports decision_sin_propuesta for duplicate ledger entries for the same proposal", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const [firstLine] = readLedgerLinesForTest(fixture.paths);
  assert.ok(firstLine !== undefined);
  const first = requireOk(parseLedgerEntry(firstLine));
  const ruleSha = sha256Hex(readRuleText(fixture.paths, "REG-FAC-001"));
  const duplicate = requireOk(
    buildLedgerEntry({
      seq: 2,
      ts: FIXED_NOW_ISO,
      action: "approve",
      proposal_id: first.proposal_id,
      kind: first.kind,
      rule_id: first.rule_id,
      rule_version: 1,
      by: "Ana Pérez",
      rule_sha256: ruleSha,
      prev_hash: first.hash,
    }),
  );
  appendLedgerLine(fixture.paths, serializeLedgerEntry(duplicate));
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.decisionWithoutProposal]);
  assert.equal(report.errors[0]?.params["reason"], CHECK_REASONS.duplicate);
  assert.equal(report.errors[0]?.params["seq"], 2);
  assert.equal(report.errors[0]?.line, 2);
});

function readLedgerLinesForTest(paths: Parameters<typeof runCheck>[0]): readonly string[] {
  return readFileSync(paths.ledgerPath, "utf8").trim().split("\n");
}

test("check reports decision_sin_propuesta for proposals still pending with a ledger entry", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const proposal = propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-PEND-001",
    title: "Pendiente",
    owner: "Ventas",
    body: "Contenido.",
  });
  const entry = requireOk(
    buildLedgerEntry({
      seq: 1,
      ts: FIXED_NOW_ISO,
      action: "reject",
      proposal_id: proposal.id,
      kind: proposal.kind,
      rule_id: proposal.rule_id,
      by: "Ana Pérez",
      prev_hash: "0".repeat(64),
    }),
  );
  appendLedgerLine(fixture.paths, serializeLedgerEntry(entry));
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.decisionWithoutProposal]);
  assert.equal(report.errors[0]?.params["reason"], CHECK_REASONS.statusMismatch);
  assert.equal(report.errors[0]?.params["expected"], "rejected");
  assert.equal(report.errors[0]?.params["actual"], "pending");
});
