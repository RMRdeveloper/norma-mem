import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { verifyLedger } from "#core/ledger.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { parseRule } from "#core/rule-document.ts";
import { readLedgerLines } from "#core/store.ts";
import { ERROR_CODES, ISSUE_CODES, type WorkspacePaths } from "#core/types.ts";

import { runNorma } from "./cli-helpers.ts";
import { propose, readProposalText, readRuleText } from "./f4-helpers.ts";
import { cleanEnv, makeWorkspace, requireOk } from "./helpers.ts";

interface JournalJson {
  readonly schema_version: number;
  readonly rule: { readonly id: string; readonly markdown: string } | null;
  readonly ledgerLine: string;
  readonly proposal: { readonly id: string; readonly markdown: string };
}

function lockFilePath(paths: WorkspacePaths): string {
  return join(paths.normaDir, ".decision.lock");
}

function journalFilePath(paths: WorkspacePaths): string {
  return join(paths.normaDir, ".decision-pending.json");
}

function ruleFilePath(paths: WorkspacePaths, ruleId: string): string {
  return join(paths.rulesDir, `${ruleId}.md`);
}

function assertNoDecisionLeftovers(paths: WorkspacePaths): void {
  const leftovers = readdirSync(paths.normaDir).filter(
    (name) => name === ".decision.lock" || name === ".decision-pending.json" || name.includes(".tmp"),
  );
  assert.deepEqual(leftovers, []);
}

function assertCheckOk(root: string): void {
  const result = runNorma(["check", "--json"], { cwd: root });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout) as { readonly ok: boolean; readonly errors: readonly unknown[] };
  assert.equal(report.ok, true);
  assert.deepEqual(report.errors, []);
}

function assertApprovedOnce(paths: WorkspacePaths, ids: readonly string[]): void {
  const lines = readLedgerLines(paths);
  assert.equal(lines.length, ids.length);
  const ledger = requireOk(verifyLedger(lines));
  assert.deepEqual(
    ledger.entries.map((entry) => entry.seq),
    ids.map((_, index) => index + 1),
  );
  assert.deepEqual(
    ledger.entries.map((entry) => entry.proposal_id),
    ids,
  );
  for (const id of ids) {
    assert.equal(ledger.entries.filter((entry) => entry.proposal_id === id).length, 1);
    assert.equal(requireOk(parseProposal(readProposalText(paths, id))).status, "approved");
  }
  assert.equal(runCheck(paths).ok, true);
}

test("crash after writing the rule leaves lock and journal and check recovers once", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  propose(paths, {
    kind: "create",
    ruleId: "REG-CRASH-001",
    title: "Caída tras regla",
    owner: "Ventas",
    body: "Contenido inicial.",
  });
  const crashed = runNorma(["approve", "P-0001", "--by", "Ana Pérez"], {
    cwd: fixture.root,
    env: cleanEnv({ NORMA_TEST_FAULT: "decision:after-rule" }),
  });
  assert.notEqual(crashed.status, 0);
  assert.equal(crashed.stdout, "");
  assert.equal(existsSync(lockFilePath(paths)), true);
  assert.equal(existsSync(journalFilePath(paths)), true);
  assert.equal(existsSync(ruleFilePath(paths, "REG-CRASH-001")), true);
  assert.equal(readLedgerLines(paths).length, 0);
  const journal = JSON.parse(readFileSync(journalFilePath(paths), "utf8")) as JournalJson;
  assert.equal(journal.schema_version, 1);
  assert.equal(journal.rule?.id, "REG-CRASH-001");
  assert.match(journal.rule?.markdown ?? "", /id: REG-CRASH-001/u);
  assert.equal(journal.proposal.id, "P-0001");
  assert.equal(requireOk(parseProposal(readProposalText(paths, "P-0001"))).status, "pending");
  assertCheckOk(fixture.root);
  assert.equal(existsSync(lockFilePath(paths)), false);
  assert.equal(existsSync(journalFilePath(paths)), false);
  const ledger = requireOk(verifyLedger(readLedgerLines(paths)));
  assert.deepEqual(
    ledger.entries.map((entry) => [entry.seq, entry.proposal_id, entry.action]),
    [[1, "P-0001", "approve"]],
  );
  assert.equal(requireOk(parseProposal(readProposalText(paths, "P-0001"))).status, "approved");
  const rule = requireOk(parseRule(readRuleText(paths, "REG-CRASH-001")));
  assert.equal(rule.version, 1);
  assert.equal(rule.body, "Contenido inicial.");
  assert.equal(runCheck(paths).ok, true);
  assertNoDecisionLeftovers(paths);
});

test("crash after ledger append is recovered by the next decision without duplicate entries", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  propose(paths, {
    kind: "create",
    ruleId: "REG-CRASH-002",
    title: "Caída tras ledger",
    owner: "Ventas",
    body: "Contenido segundo.",
  });
  propose(paths, {
    kind: "create",
    ruleId: "REG-CRASH-003",
    title: "Siguiente decisión",
    owner: "Ventas",
    body: "Contenido tercero.",
  });
  const crashed = runNorma(["approve", "P-0001", "--by", "Ana Pérez"], {
    cwd: fixture.root,
    env: cleanEnv({ NORMA_TEST_FAULT: "decision:after-ledger" }),
  });
  assert.notEqual(crashed.status, 0);
  assert.equal(existsSync(lockFilePath(paths)), true);
  assert.equal(existsSync(journalFilePath(paths)), true);
  assert.equal(readLedgerLines(paths).length, 1);
  assert.equal(existsSync(ruleFilePath(paths, "REG-CRASH-002")), true);
  assert.equal(requireOk(parseProposal(readProposalText(paths, "P-0001"))).status, "pending");
  const next = runNorma(["approve", "P-0002", "--by", "Ana Pérez"], { cwd: fixture.root });
  assert.equal(next.status, 0, next.stderr);
  assert.equal(existsSync(lockFilePath(paths)), false);
  assert.equal(existsSync(journalFilePath(paths)), false);
  assertApprovedOnce(paths, ["P-0001", "P-0002"]);
  assert.equal(requireOk(parseRule(readRuleText(paths, "REG-CRASH-002"))).version, 1);
  assert.equal(requireOk(parseRule(readRuleText(paths, "REG-CRASH-003"))).version, 1);
  assertNoDecisionLeftovers(paths);
});

test("crash after ledger append on reject recovers the rejection without duplicating its entry", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  propose(paths, {
    kind: "create",
    ruleId: "REG-REJECT-001",
    title: "Rechazo interrumpido",
    owner: "Ventas",
    body: "Contenido del rechazo.",
  });
  const crashed = runNorma(["reject", "P-0001", "--by", "Ana Pérez", "--reason", "No aprobada"], {
    cwd: fixture.root,
    env: cleanEnv({ NORMA_TEST_FAULT: "decision:after-ledger" }),
  });
  assert.notEqual(crashed.status, 0);
  assert.equal(existsSync(lockFilePath(paths)), true);
  assert.equal(existsSync(journalFilePath(paths)), true);
  assert.equal(existsSync(ruleFilePath(paths, "REG-REJECT-001")), false);
  assert.equal(readLedgerLines(paths).length, 1);
  assert.equal(requireOk(parseProposal(readProposalText(paths, "P-0001"))).status, "pending");
  const journal = JSON.parse(readFileSync(journalFilePath(paths), "utf8")) as JournalJson;
  assert.equal(journal.rule, null);
  assertCheckOk(fixture.root);
  assert.equal(existsSync(lockFilePath(paths)), false);
  assert.equal(existsSync(journalFilePath(paths)), false);
  const ledger = requireOk(verifyLedger(readLedgerLines(paths)));
  assert.deepEqual(
    ledger.entries.map((entry) => [entry.seq, entry.proposal_id, entry.action]),
    [[1, "P-0001", "reject"]],
  );
  assert.equal(requireOk(parseProposal(readProposalText(paths, "P-0001"))).status, "rejected");
  assert.equal(existsSync(ruleFilePath(paths, "REG-REJECT-001")), false);
  assertNoDecisionLeftovers(paths);
});

test("check reports decision_pendiente when the pending journal cannot be recovered", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  writeFileSync(journalFilePath(paths), "{not-json", "utf8");
  const report = runCheck(paths);
  assert.equal(report.ok, false);
  assert.equal(report.errors.length, 1);
  const issue = report.errors[0];
  assert.equal(issue?.code, ISSUE_CODES.pendingDecision);
  assert.equal(issue?.severity, "error");
  assert.equal(issue?.params["reason"], ERROR_CODES.internal);
  assert.equal(existsSync(lockFilePath(paths)), false);
  rmSync(journalFilePath(paths), { force: true });
  const clean = runCheck(paths);
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.errors, []);
  assertNoDecisionLeftovers(paths);
});
