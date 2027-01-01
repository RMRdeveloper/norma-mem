import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { MCP_WORKSPACE_TOOLS } from "#core/mcp-contract.ts";

import { makeCliWorkspace, parseJson, runNorma } from "./cli-helpers.ts";
import { mcpCheckReport, runCliCheckJson, withMcp } from "./f7-helpers.ts";
import { callToolJson, listToolNames } from "./mcp-helpers.ts";
import {
  runCliJson,
  type GetJson,
  type ProposalJson,
  type RuleJson,
  type RuleListJson,
  type SearchJson,
  type ThreeRepos,
} from "./multi-repo-common.ts";

function seedSharedMultiRepoState(root: string, repos: ThreeRepos): void {
  const [api, web, workers] = repos;
  const proposed = runNorma(
    [
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-MULTI-001",
      "--title",
      "Regla compartida",
      "--owner",
      "Ventas",
      "--body",
      "Contenido compartido.",
    ],
    { cwd: api.src },
  );
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.match(proposed.stdout, /P-0001/u);
  assert.equal(existsSync(join(root, "norma", "proposals", "P-0001.md")), true);
  const approved = runNorma(["approve", "P-0001", "--by", "Ana Pérez"], { cwd: web.dir });
  assert.equal(approved.status, 0, approved.stderr);
  const updated = runNorma(
    ["propose", "--kind", "update", "--id", "REG-MULTI-001", "--body", "Contenido compartido actualizado."],
    { cwd: workers.src },
  );
  assert.equal(updated.status, 0, updated.stderr);
  assert.match(updated.stdout, /P-0002/u);
  const approvedUpdate = runNorma(["approve", "P-0002", "--by", "Ana Pérez"], { cwd: api.src });
  assert.equal(approvedUpdate.status, 0, approvedUpdate.stderr);
  const ledgerLines = readFileSync(join(root, "norma", "ledger.jsonl"), "utf8")
    .trimEnd()
    .split("\n");
  assert.equal(ledgerLines.length, 2);
  assert.deepEqual(
    ledgerLines.map((line) => parseJson<{ readonly proposal_id: string }>(line).proposal_id),
    ["P-0001", "P-0002"],
  );
}

function assertChildCanonsAbsent(repos: ThreeRepos): void {
  for (const repo of repos) {
    assert.equal(existsSync(join(repo.dir, "norma")), false, repo.name);
    assert.equal(existsSync(join(repo.dir, "AGENTS.md")), false, repo.name);
  }
}

function assertCliSharedRuleVisible(root: string, repos: ThreeRepos): void {
  const [api, web, workers] = repos;
  for (const repo of [api, web, workers]) {
    const shown = runNorma(["show", "REG-MULTI-001", "--json"], { cwd: repo.src });
    assert.equal(shown.status, 0, shown.stderr);
    const rule = parseJson<RuleJson>(shown.stdout);
    assert.equal(rule.id, "REG-MULTI-001");
    assert.equal(rule.status, "active");
    assert.equal(rule.version, 2);
    assert.equal(rule.body, "Contenido compartido actualizado.");
  }
  const search = runCliJson<SearchJson>(web.dir, ["search", "compartido", "--json"]);
  assert.deepEqual(
    search.results.map((hit) => hit.id),
    ["REG-MULTI-001"],
  );
  const listed = runCliJson<RuleListJson>(workers.dir, ["list", "--json"]);
  assert.equal(listed.total, 1);
  const check = runCliCheckJson(root).report;
  assert.equal(check.ok, true);
  assert.deepEqual(check.stats, { rules: 1, active: 1, deprecated: 0, proposals: 2, pending: 0, ledger_entries: 2 });
}

async function assertMcpFromChildAndRoot(root: string, repos: ThreeRepos, outside: string): Promise<void> {
  const [api] = repos;
  await withMcp({ cwd: api.src }, async (session) => {
    assert.deepEqual(await listToolNames(session), [...MCP_WORKSPACE_TOOLS]);
    const got = await callToolJson<GetJson>(session, "norma_get_rule", { rule_id: "REG-MULTI-001" });
    assert.equal(got.meta.version, 2);
    assert.equal(got.body, "Contenido compartido actualizado.");
    const created = await callToolJson<ProposalJson>(session, "norma_propose_change", {
      kind: "create",
      rule_id: "REG-MULTI-002",
      title: "Regla del hijo",
      owner: "Ventas",
      body: "Creada desde el repo hijo.",
    });
    assert.equal(created.proposal_id, "P-0003");
    const reviewed = await callToolJson<{ readonly review_token: string }>(session, "norma_review_proposal", {
      proposal_id: "P-0003",
    });
    const approved = await callToolJson<{ readonly ledger_seq: number; readonly rule_version: number }>(
      session,
      "norma_approve_proposal",
      {
        proposal_id: "P-0003",
        approved_by: "Ana Pérez",
        review_token: reviewed.review_token,
        confirm: true,
      },
    );
    assert.deepEqual({ seq: approved.ledger_seq, version: approved.rule_version }, { seq: 3, version: 1 });
    const mcpReport = await mcpCheckReport(session);
    assert.deepEqual(mcpReport, runCliCheckJson(root).report);
    assert.equal(mcpReport.ok, true);
    assert.deepEqual(mcpReport.stats, {
      rules: 2,
      active: 2,
      deprecated: 0,
      proposals: 3,
      pending: 0,
      ledger_entries: 3,
    });
  });
  await withMcp({ cwd: outside, args: ["--root", root] }, async (session) => {
    assert.deepEqual(await listToolNames(session), [...MCP_WORKSPACE_TOOLS]);
    const first = await callToolJson<GetJson>(session, "norma_get_rule", { rule_id: "REG-MULTI-001" });
    const second = await callToolJson<GetJson>(session, "norma_get_rule", { rule_id: "REG-MULTI-002" });
    assert.equal(first.meta.version, 2);
    assert.equal(second.body, "Creada desde el repo hijo.");
  });
}

function assertCliFromChildAndRoot(root: string, webDir: string, outside: string): void {
  const cliFromWeb = runNorma(["show", "REG-MULTI-002", "--json"], { cwd: webDir });
  assert.equal(cliFromWeb.status, 0, cliFromWeb.stderr);
  assert.equal(parseJson<RuleJson>(cliFromWeb.stdout).body, "Creada desde el repo hijo.");
  const cliFromOutside = runNorma(["show", "REG-MULTI-002", "--json", "--root", root], { cwd: outside });
  assert.equal(cliFromOutside.status, 0, cliFromOutside.stderr);
  assert.equal(parseJson<RuleJson>(cliFromOutside.stdout).id, "REG-MULTI-002");
}

export async function runMultiRepoSharingScenario(root: string, repos: ThreeRepos): Promise<void> {
  seedSharedMultiRepoState(root, repos);
  assertChildCanonsAbsent(repos);
  assertCliSharedRuleVisible(root, repos);
  const outside = makeCliWorkspace();
  try {
    await assertMcpFromChildAndRoot(root, repos, outside.root);
    const [, web] = repos;
    assertCliFromChildAndRoot(root, web.dir, outside.root);
  } finally {
    outside.cleanup();
  }
  assertChildCanonsAbsent(repos);
}
