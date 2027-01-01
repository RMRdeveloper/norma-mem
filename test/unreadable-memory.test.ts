import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test, { type TestContext } from "node:test";

import { runCheck } from "#core/check.ts";
import { workspacePaths } from "#core/config.ts";
import { buildContext } from "#core/context.ts";
import { approveProposal, createProposal, listProposals, rejectProposal, reviewProposal } from "#core/proposals.ts";
import { getRule, listRules, searchWorkspace } from "#core/queries.ts";
import type { Result } from "#core/result.ts";
import { loadReadableSnapshot, loadSnapshot, snapshotUnreadableError } from "#core/snapshot.ts";
import { ISSUE_CODES, ERROR_CODES, type ErrorParams, type WorkspacePaths } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";

import { createCliWorkspace, parseJson, readText, runNorma, seedRuleWithCli, workspacePath } from "./cli-helpers.ts";
import { createApprovedRule, propose, readWorkspaceData, sequentialDeps } from "./f4-helpers.ts";
import { makeWorkspace, requireErr, requireOk } from "./helpers.ts";
import { removeUnreadableFiles, UNREADABLE_FILES, writeUnreadableFiles } from "./unreadable-fixtures.ts";

function unreadableParams(result: Result<unknown>): ErrorParams {
  const error = requireErr(result);
  assert.equal(error.code, ERROR_CODES.unreadableMemory);
  assert.equal(error.params["count"], UNREADABLE_FILES.length);
  assert.equal(error.params["files"], UNREADABLE_FILES.join(", "));
  return error.params;
}

function assertNoDecisionFiles(paths: WorkspacePaths): void {
  const leftovers = readdirSync(paths.normaDir).filter(
    (name) => name === ".decision.lock" || name === ".decision-pending.json" || name.includes(".tmp"),
  );
  assert.deepEqual(leftovers, []);
}

function seedReadableWorkspace(t: TestContext): ReturnType<typeof makeWorkspace> {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-GOOD-001", "Regla buena", "Contenido bueno de la regla.");
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-NEW-001",
    title: "Nueva regla",
    owner: "Ventas",
    body: "Contenido nuevo.",
  });
  return fixture;
}

test("check reports regla_invalida and propuesta_invalida per unreadable file and snapshot lists them", (t) => {
  const fixture = seedReadableWorkspace(t);
  const { paths } = fixture;
  writeUnreadableFiles(paths);
  const report = runCheck(paths);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.errors.map((issue) => issue.code),
    [ISSUE_CODES.invalidRule, ISSUE_CODES.invalidRule, ISSUE_CODES.invalidProposal],
  );
  const ruleIssues = report.errors.filter((issue) => issue.code === ISSUE_CODES.invalidRule);
  assert.deepEqual(
    ruleIssues.map((issue) => issue.file),
    [UNREADABLE_FILES[0], UNREADABLE_FILES[1]],
  );
  const proposalIssue = report.errors.find((issue) => issue.code === ISSUE_CODES.invalidProposal);
  assert.equal(proposalIssue?.file, UNREADABLE_FILES[2]);
  const snapshot = loadSnapshot(paths);
  assert.deepEqual(
    snapshot.rules.map((rule) => rule.id),
    ["REG-GOOD-001"],
  );
  assert.deepEqual(
    snapshot.unreadable.map((entry) => [entry.kind, entry.file]),
    [
      ["rule", UNREADABLE_FILES[0]],
      ["rule", UNREADABLE_FILES[1]],
      ["proposal", UNREADABLE_FILES[2]],
    ],
  );
  unreadableParams(loadReadableSnapshot(paths));
  const error = snapshotUnreadableError(snapshot);
  assert.equal(error?.code, ERROR_CODES.unreadableMemory);
  assert.equal(error?.params["count"], UNREADABLE_FILES.length);
});

function coreReadResults(paths: WorkspacePaths): readonly Result<unknown>[] {
  return [
    searchWorkspace(paths, "contenido"),
    listRules(paths),
    getRule(paths, "REG-GOOD-001"),
    buildContext(paths, { task: "contenido", messages: getMessages("es").context }),
    listProposals(paths),
    reviewProposal(paths, { proposalId: "P-0001" }),
    createProposal(
      paths,
      { kind: "create", ruleId: "REG-NEW-002", title: "Nueva", owner: "Ventas", body: "Contenido." },
      sequentialDeps,
    ),
  ];
}

function decisionResults(paths: WorkspacePaths): readonly Result<unknown>[] {
  return [
    approveProposal(paths, { proposalId: "P-0002", by: "Ana Pérez" }, sequentialDeps),
    rejectProposal(paths, { proposalId: "P-0002", by: "Ana Pérez", reason: "No" }, sequentialDeps),
  ];
}

function assertCoreRecovered(paths: WorkspacePaths): void {
  requireOk(loadReadableSnapshot(paths));
  assert.ok(requireOk(searchWorkspace(paths, "contenido")).some((hit) => hit.rule.id === "REG-GOOD-001"));
  assert.deepEqual(
    requireOk(listRules(paths)).rules.map((rule) => rule.id),
    ["REG-GOOD-001"],
  );
  assert.equal(requireOk(getRule(paths, "REG-GOOD-001")).rule.id, "REG-GOOD-001");
  const context = requireOk(buildContext(paths, { task: "contenido", messages: getMessages("es").context }));
  assert.ok(context.results.some((hit) => hit.rule.id === "REG-GOOD-001"));
  assert.equal(requireOk(listProposals(paths, { status: "all" })).total, 2);
  assert.equal(requireOk(reviewProposal(paths, { proposalId: "P-0002" })).proposal.id, "P-0002");
  const created = requireOk(
    createProposal(
      paths,
      { kind: "create", ruleId: "REG-NEW-002", title: "Nueva", owner: "Ventas", body: "Contenido nuevo dos." },
      sequentialDeps,
    ),
  );
  assert.equal(created.id, "P-0003");
  assert.equal(
    requireOk(approveProposal(paths, { proposalId: "P-0002", by: "Ana Pérez" }, sequentialDeps)).status,
    "approved",
  );
  assert.equal(runCheck(paths).ok, true);
  assertNoDecisionFiles(paths);
}

test("core reads, proposals and decisions fail closed with memoria_ilegible until files are repaired", (t) => {
  const fixture = seedReadableWorkspace(t);
  const { paths } = fixture;
  writeUnreadableFiles(paths);
  const before = readWorkspaceData(paths);
  for (const result of [...coreReadResults(paths), ...decisionResults(paths)]) {
    unreadableParams(result);
  }
  assert.deepEqual(readWorkspaceData(paths), before);
  assertNoDecisionFiles(paths);
  removeUnreadableFiles(paths);
  assertCoreRecovered(paths);
});

function seedCliWorkspace(t: TestContext): string {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  seedRuleWithCli(fixture.root, {
    id: "REG-GOOD-001",
    title: "Regla buena",
    owner: "Ventas",
    body: "Contenido bueno de la regla.",
  });
  const proposed = runNorma(
    [
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-NEW-001",
      "--title",
      "Nueva",
      "--owner",
      "Ventas",
      "--body",
      "Contenido.",
    ],
    { cwd: fixture.root },
  );
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.match(proposed.stdout, /P-0002/u);
  return fixture.root;
}

function assertCliCheckCodes(root: string): void {
  const checkRun = runNorma(["check", "--json"], { cwd: root });
  assert.equal(checkRun.status, 1, checkRun.stderr);
  assert.equal(checkRun.stderr, "");
  const report = parseJson<{
    readonly ok: boolean;
    readonly errors: readonly { readonly code: string; readonly file?: string }[];
  }>(checkRun.stdout);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.errors.filter((error) => error.code === ISSUE_CODES.invalidRule).map((error) => error.file),
    [UNREADABLE_FILES[0], UNREADABLE_FILES[1]],
  );
  assert.equal(report.errors.find((error) => error.code === ISSUE_CODES.invalidProposal)?.file, UNREADABLE_FILES[2]);
}

function assertCliReadsFail(root: string): void {
  const commands: readonly (readonly string[])[] = [
    ["search", "contenido", "--json"],
    ["list", "--json"],
    ["context", "contenido", "--json"],
    ["show", "REG-GOOD-001", "--json"],
  ];
  for (const args of commands) {
    const result = runNorma(args, { cwd: root });
    assert.equal(result.status, 1, args.join(" "));
    assert.equal(result.stdout, "", args.join(" "));
    assert.match(result.stderr, /^Error \[memoria_ilegible\]: /u, args.join(" "));
    assert.match(result.stderr, /No se devuelven resultados parciales ni se escribe nada/u);
    assert.match(result.stderr, /REG-BADSTATUS-001\.md/u);
    assert.match(result.stderr, /REG-BADYAML-001\.md/u);
    assert.match(result.stderr, /P-0003\.md/u);
  }
  const blockedPropose = runNorma(
    [
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-NEW-002",
      "--title",
      "Nueva",
      "--owner",
      "Ventas",
      "--body",
      "Contenido.",
    ],
    { cwd: root },
  );
  assert.equal(blockedPropose.status, 1);
  assert.match(blockedPropose.stderr, /^Error \[memoria_ilegible\]: /u);
  const blockedApprove = runNorma(["approve", "P-0002", "--by", "Ana Pérez"], { cwd: root });
  assert.equal(blockedApprove.status, 1);
  assert.match(blockedApprove.stderr, /^Error \[memoria_ilegible\]: /u);
}

function assertCliReadsRecover(root: string): void {
  const searchOk = runNorma(["search", "contenido", "--json"], { cwd: root });
  assert.equal(searchOk.status, 0, searchOk.stderr);
  const hits = parseJson<{ readonly results: readonly { readonly id: string }[] }>(searchOk.stdout).results;
  assert.ok(hits.some((hit) => hit.id === "REG-GOOD-001"));
  const listOk = runNorma(["list", "--json"], { cwd: root });
  assert.equal(listOk.status, 0, listOk.stderr);
  const rules = parseJson<{ readonly rules: readonly { readonly id: string }[] }>(listOk.stdout).rules;
  assert.deepEqual(
    rules.map((rule) => rule.id),
    ["REG-GOOD-001"],
  );
  const contextOk = runNorma(["context", "contenido", "--json"], { cwd: root });
  assert.equal(contextOk.status, 0, contextOk.stderr);
  assert.equal(parseJson<{ readonly not_found: boolean }>(contextOk.stdout).not_found, false);
  const showOk = runNorma(["show", "REG-GOOD-001", "--json"], { cwd: root });
  assert.equal(showOk.status, 0, showOk.stderr);
  assert.equal(parseJson<{ readonly id: string }>(showOk.stdout).id, "REG-GOOD-001");
  const checkOk = runNorma(["check", "--json"], { cwd: root });
  assert.equal(checkOk.status, 0, checkOk.stderr);
  assert.equal(parseJson<{ readonly ok: boolean }>(checkOk.stdout).ok, true);
}

test("CLI search, list, show and context fail closed on unreadable memory and recover after repair", (t) => {
  const root = seedCliWorkspace(t);
  const paths = workspacePaths(root);
  writeUnreadableFiles(paths);
  assertCliCheckCodes(root);
  const ledgerPath = workspacePath(root, "norma", "ledger.jsonl");
  const proposalPath = workspacePath(root, "norma", "proposals", "P-0002.md");
  const ledgerBefore = readText(ledgerPath);
  const proposalBefore = readText(proposalPath);
  assertCliReadsFail(root);
  assert.equal(readText(ledgerPath), ledgerBefore);
  assert.equal(readText(proposalPath), proposalBefore);
  assert.equal(readdirSync(workspacePath(root, "norma", "proposals")).includes("P-0004.md"), false);
  removeUnreadableFiles(paths);
  assertCliReadsRecover(root);
});
