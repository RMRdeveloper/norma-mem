import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { runCheck } from "#core/check.ts";
import { acquireDecisionLock, releaseDecisionLock } from "#core/decision-lock.ts";
import { verifyLedger } from "#core/ledger.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { approveProposal, rejectProposal } from "#core/proposals.ts";
import { parseRule } from "#core/rule-document.ts";
import { readLedgerLines } from "#core/store.ts";
import { ERROR_CODES, type WorkspacePaths } from "#core/types.ts";

import { propose, readProposalText, readRuleText, readWorkspaceData, sequentialDeps } from "./f4-helpers.ts";
import { cleanEnv, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

const BUNDLE_PATH = fileURLToPath(new URL("../dist/norma.cjs", import.meta.url));

interface ChildResult {
  readonly status: number | null;
  readonly stderr: string;
}

function lockFilePath(paths: WorkspacePaths): string {
  return join(paths.normaDir, ".decision.lock");
}

function journalFilePath(paths: WorkspacePaths): string {
  return join(paths.normaDir, ".decision-pending.json");
}

function assertNoDecisionLeftovers(paths: WorkspacePaths): void {
  const leftovers = readdirSync(paths.normaDir).filter(
    (name) => name === ".decision.lock" || name === ".decision-pending.json" || name.includes(".tmp"),
  );
  assert.deepEqual(leftovers, []);
}

function spawnApprove(root: string, proposalId: string, actor: string): Promise<ChildResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BUNDLE_PATH, "approve", proposalId, "--by", actor], {
      cwd: root,
      env: cleanEnv(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => {
      resolve({ status, stderr });
    });
  });
}

function pendingCreate(paths: WorkspacePaths, ruleId: string): void {
  propose(paths, {
    kind: "create",
    ruleId,
    title: "Regla bloqueada",
    owner: "Ventas",
    body: `Contenido de ${ruleId}.`,
  });
}

test("six child processes approve distinct proposals concurrently with consecutive valid ledger entries", async (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  const ids: string[] = [];
  for (let index = 1; index <= 6; index += 1) {
    ids.push(
      propose(paths, {
        kind: "create",
        ruleId: `REG-PAR-00${index}`,
        title: `Regla paralela ${index}`,
        owner: "Ventas",
        body: `Contenido paralelo ${index}.`,
      }).id,
    );
  }
  assert.deepEqual(ids, ["P-0001", "P-0002", "P-0003", "P-0004", "P-0005", "P-0006"]);
  const results = await Promise.all(ids.map((id, index) => spawnApprove(fixture.root, id, `Persona ${index + 1}`)));
  for (const [index, result] of results.entries()) {
    assert.equal(result.status, 0, `${ids[index]}: ${result.stderr}`);
  }
  const ledger = requireOk(verifyLedger(readLedgerLines(paths)));
  assert.deepEqual(
    ledger.entries.map((entry) => entry.seq),
    [1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(ledger.entries.map((entry) => entry.proposal_id).toSorted(), ids.toSorted());
  assert.equal(new Set(ledger.entries.map((entry) => entry.proposal_id)).size, 6);
  for (const entry of ledger.entries) {
    assert.equal(entry.action, "approve");
  }
  for (const id of ids) {
    assert.equal(requireOk(parseProposal(readProposalText(paths, id))).status, "approved");
  }
  for (let index = 1; index <= 6; index += 1) {
    const rule = requireOk(parseRule(readRuleText(paths, `REG-PAR-00${index}`)));
    assert.equal(rule.status, "active");
    assert.equal(rule.version, 1);
  }
  const report = runCheck(paths);
  assert.equal(report.ok, true);
  assert.equal(report.stats.rules, 6);
  assert.equal(report.stats.active, 6);
  assert.equal(report.stats.proposals, 6);
  assert.equal(report.stats.pending, 0);
  assert.equal(report.stats.ledger_entries, 6);
  assert.equal(existsSync(lockFilePath(paths)), false);
  assert.equal(existsSync(journalFilePath(paths)), false);
  assertNoDecisionLeftovers(paths);
});

test("a live lock times out with bloqueo_ocupado and approve or reject write nothing", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  pendingCreate(paths, "REG-LOCK-001");
  const lockFile = lockFilePath(paths);
  const lockContent = JSON.stringify({ pid: process.pid, token: "held-by-another-process" });
  writeFileSync(lockFile, lockContent, "utf8");
  const before = readWorkspaceData(paths);
  const deps = { ...sequentialDeps, lockTimeoutMs: 150, lockStaleMs: 30_000 };
  const approveError = requireErr(approveProposal(paths, { proposalId: "P-0001", by: "Ana Pérez" }, deps));
  assert.equal(approveError.code, ERROR_CODES.lockBusy);
  assert.equal(approveError.params["timeout_ms"], 150);
  assert.deepEqual(readWorkspaceData(paths), before);
  const rejectError = requireErr(rejectProposal(paths, { proposalId: "P-0001", by: "Ana Pérez", reason: "No" }, deps));
  assert.equal(rejectError.code, ERROR_CODES.lockBusy);
  assert.equal(rejectError.params["timeout_ms"], 150);
  assert.deepEqual(readWorkspaceData(paths), before);
  assert.equal(readFileSync(lockFile, "utf8"), lockContent);
  assert.equal(existsSync(journalFilePath(paths)), false);
});

test("a lock left by a dead PID is cleaned and the approval prospers", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  pendingCreate(paths, "REG-DEAD-001");
  const dead = spawnSync(process.execPath, ["-e", ""]);
  if (dead.pid === undefined) {
    throw new Error("The short-lived child did not expose a PID");
  }
  writeFileSync(lockFilePath(paths), JSON.stringify({ pid: dead.pid, token: "dead-owner" }), "utf8");
  const approved = requireOk(
    approveProposal(paths, { proposalId: "P-0001", by: "Ana Pérez" }, { ...sequentialDeps, lockTimeoutMs: 150 }),
  );
  assert.equal(approved.ruleVersion, 1);
  assert.equal(existsSync(lockFilePath(paths)), false);
  assert.equal(existsSync(journalFilePath(paths)), false);
  assert.equal(readLedgerLines(paths).length, 1);
  assert.equal(runCheck(paths).ok, true);
  assertNoDecisionLeftovers(paths);
});

test("a lock whose mtime is older than the stale window is cleaned even if its PID is alive", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  pendingCreate(paths, "REG-OLD-001");
  const lockFile = lockFilePath(paths);
  writeFileSync(lockFile, JSON.stringify({ pid: process.pid, token: "old-owner" }), "utf8");
  const oldTime = new Date(Date.now() - 60_000);
  utimesSync(lockFile, oldTime, oldTime);
  const approved = requireOk(
    approveProposal(paths, { proposalId: "P-0001", by: "Ana Pérez" }, { ...sequentialDeps, lockTimeoutMs: 150 }),
  );
  assert.equal(approved.ruleVersion, 1);
  assert.equal(existsSync(lockFile), false);
  assert.equal(existsSync(journalFilePath(paths)), false);
  assert.equal(runCheck(paths).ok, true);
  assertNoDecisionLeftovers(paths);
});

test("releaseDecisionLock only removes the lock file that holds its own token", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  const lock = requireOk(acquireDecisionLock(paths));
  const replacement = JSON.stringify({ pid: process.pid, token: "newer-owner" });
  writeFileSync(lock.path, replacement, "utf8");
  releaseDecisionLock(lock);
  assert.equal(readFileSync(lock.path, "utf8"), replacement);
  assert.equal(existsSync(lock.path), true);
});
