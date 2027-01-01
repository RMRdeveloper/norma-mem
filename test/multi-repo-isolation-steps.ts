import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { MCP_WORKSPACE_TOOLS } from "#core/mcp-contract.ts";

import { parseJson, runNorma, seedRuleWithCli } from "./cli-helpers.ts";
import { mcpCheckReport, runCliCheckJson, snapshotWorkspaceData, withMcp } from "./f7-helpers.ts";
import { callToolError, callToolJson, listToolNames } from "./mcp-helpers.ts";
import {
  runCliJson,
  type GetJson,
  type ListedProposals,
  type ProposalJson,
  type RuleJson,
  type RuleListJson,
  type SearchJson,
} from "./multi-repo-common.ts";

function assertNestedCliResolution(root: string, apiDir: string, nestedSrc: string): void {
  const innerList = runCliJson<RuleListJson>(nestedSrc, ["list", "--json"]);
  assert.deepEqual(
    innerList.rules.map((rule) => rule.id),
    ["REG-INNER-001"],
  );
  const parentVisibleFromApi = runCliJson<RuleListJson>(apiDir, ["list", "--json"]);
  assert.deepEqual(
    parentVisibleFromApi.rules.map((rule) => rule.id),
    ["REG-PARENT-001"],
  );
  const innerFromApi = runNorma(["show", "REG-INNER-001"], { cwd: apiDir });
  assert.equal(innerFromApi.status, 1);
  assert.match(innerFromApi.stderr, /^Error \[regla_no_encontrada\]:/u);
  const parentFromNested = runNorma(["show", "REG-PARENT-001"], { cwd: nestedSrc });
  assert.equal(parentFromNested.status, 1);
  assert.match(parentFromNested.stderr, /^Error \[regla_no_encontrada\]:/u);
  const explicitParent = runNorma(["show", "REG-PARENT-001", "--json", "--root", root], { cwd: nestedSrc });
  assert.equal(explicitParent.status, 0, explicitParent.stderr);
  assert.equal(parseJson<RuleJson>(explicitParent.stdout).id, "REG-PARENT-001");
}

async function assertNestedMcpResolution(root: string, apiDir: string, nestedSrc: string): Promise<void> {
  await withMcp({ cwd: nestedSrc }, async (session) => {
    const listed = await callToolJson<RuleListJson>(session, "norma_list_rules");
    assert.equal(listed.total, 1);
    assert.deepEqual(
      listed.rules.map((rule) => rule.id),
      ["REG-INNER-001"],
    );
    const inner = await callToolJson<GetJson>(session, "norma_get_rule", { rule_id: "REG-INNER-001" });
    assert.equal(inner.body, "Nested workspace content.");
    const missing = await callToolError(session, "norma_get_rule", { rule_id: "REG-PARENT-001" });
    assert.match(missing, /^Error \[regla_no_encontrada\]:/u);
    const report = await mcpCheckReport(session);
    assert.equal(report.ok, true);
    assert.deepEqual(report.stats, { rules: 1, active: 1, deprecated: 0, proposals: 1, pending: 0, ledger_entries: 1 });
  });
  await withMcp({ cwd: apiDir }, async (session) => {
    assert.equal((await callToolJson<RuleListJson>(session, "norma_list_rules")).total, 1);
    const innerMissing = await callToolError(session, "norma_get_rule", { rule_id: "REG-INNER-001" });
    assert.match(innerMissing, /^Error \[regla_no_encontrada\]:/u);
    assert.equal(
      (await callToolJson<GetJson>(session, "norma_get_rule", { rule_id: "REG-PARENT-001" })).meta.id,
      "REG-PARENT-001",
    );
  });
  await withMcp({ cwd: nestedSrc, args: ["--root", root] }, async (session) => {
    assert.equal(
      (await callToolJson<GetJson>(session, "norma_get_rule", { rule_id: "REG-PARENT-001" })).meta.id,
      "REG-PARENT-001",
    );
    const innerMissing = await callToolError(session, "norma_get_rule", { rule_id: "REG-INNER-001" });
    assert.match(innerMissing, /^Error \[regla_no_encontrada\]:/u);
  });
}

export async function runNestedWorkspaceScenario(root: string): Promise<void> {
  const apiDir = join(root, "api");
  const nested = join(apiDir, "legacy");
  const nestedSrc = join(nested, "src");
  mkdirSync(nestedSrc, { recursive: true });
  seedRuleWithCli(root, {
    id: "REG-PARENT-001",
    title: "Regla padre",
    owner: "Ventas",
    body: "Contenido del workspace padre.",
  });
  const nestedInit = runNorma(["init", "--lang", "en-US"], { cwd: nested });
  assert.equal(nestedInit.status, 0, nestedInit.stderr);
  seedRuleWithCli(nested, {
    id: "REG-INNER-001",
    title: "Inner rule",
    owner: "Sales",
    body: "Nested workspace content.",
  });
  assert.equal(
    readFileSync(join(root, "norma", "ledger.jsonl"), "utf8")
      .trimEnd()
      .split("\n").length,
    1,
  );
  assert.equal(
    readFileSync(join(nested, "norma", "ledger.jsonl"), "utf8")
      .trimEnd()
      .split("\n").length,
    1,
  );
  assertNestedCliResolution(root, apiDir, nestedSrc);
  await assertNestedMcpResolution(root, apiDir, nestedSrc);
}

function assertCliIsolation(alphaRoot: string, betaRoot: string): void {
  const alphaList = runCliJson<RuleListJson>(alphaRoot, ["list", "--json"]);
  const betaList = runCliJson<RuleListJson>(betaRoot, ["list", "--json"]);
  assert.deepEqual(
    alphaList.rules.map((rule) => rule.id),
    ["REG-ALPHA-001"],
  );
  assert.deepEqual(
    betaList.rules.map((rule) => rule.id),
    ["REG-BETA-001"],
  );
  const crossShow = runNorma(["show", "REG-BETA-001"], { cwd: alphaRoot });
  assert.equal(crossShow.status, 1);
  assert.equal(crossShow.stdout, "");
  assert.match(crossShow.stderr, /^Error \[regla_no_encontrada\]:/u);
  const searchAlpha = runCliJson<SearchJson>(alphaRoot, ["search", "exclusivo", "--json"]);
  assert.equal(searchAlpha.results.length, 1);
  const searchBetaTerm = runCliJson<SearchJson>(alphaRoot, ["search", "beta", "--json"]);
  assert.equal(searchBetaTerm.not_found, true);
  const explicitRoot = runNorma(["show", "REG-BETA-001", "--json", "--root", betaRoot], { cwd: alphaRoot });
  assert.equal(explicitRoot.status, 0, explicitRoot.stderr);
  assert.equal(parseJson<RuleJson>(explicitRoot.stdout).id, "REG-BETA-001");
  assert.equal(runCliCheckJson(alphaRoot).report.stats["rules"], 1);
  assert.equal(runCliCheckJson(betaRoot).report.stats["rules"], 1);
}

async function assertMcpIsolation(alphaRoot: string, betaRoot: string): Promise<void> {
  await withMcp({ cwd: alphaRoot }, async (alpha) => {
    await withMcp({ cwd: betaRoot }, async (beta) => {
      assert.deepEqual(await listToolNames(alpha), [...MCP_WORKSPACE_TOOLS]);
      assert.deepEqual(await listToolNames(beta), [...MCP_WORKSPACE_TOOLS]);
      assert.equal(
        (await callToolJson<GetJson>(alpha, "norma_get_rule", { rule_id: "REG-ALPHA-001" })).meta.id,
        "REG-ALPHA-001",
      );
      assert.equal(
        (await callToolJson<GetJson>(beta, "norma_get_rule", { rule_id: "REG-BETA-001" })).meta.id,
        "REG-BETA-001",
      );
      const alphaCross = await callToolError(alpha, "norma_get_rule", { rule_id: "REG-BETA-001" });
      assert.match(alphaCross, /^Error \[regla_no_encontrada\]:/u);
      const betaCross = await callToolError(beta, "norma_get_rule", { rule_id: "REG-ALPHA-001" });
      assert.match(betaCross, /^Error \[regla_no_encontrada\]:/u);
      const created = await callToolJson<ProposalJson>(alpha, "norma_propose_change", {
        kind: "create",
        rule_id: "REG-ALPHA-002",
        title: "Nueva alfa",
        owner: "Ventas",
        body: "Otra regla alfa.",
      });
      assert.equal(created.proposal_id, "P-0002");
      const alphaPending = await callToolJson<ListedProposals>(alpha, "norma_list_proposals", {});
      const betaPending = await callToolJson<ListedProposals>(beta, "norma_list_proposals", {});
      assert.equal(alphaPending.count, 1);
      assert.equal(alphaPending.proposals[0]?.proposal_id, "P-0002");
      assert.equal(betaPending.count, 0);
      assert.equal((await mcpCheckReport(alpha)).stats["proposals"], 2);
      assert.equal((await mcpCheckReport(beta)).stats["proposals"], 1);
    });
  });
}

export async function runUnrelatedWorkspacesScenario(alphaRoot: string, betaRoot: string): Promise<void> {
  seedRuleWithCli(alphaRoot, {
    id: "REG-ALPHA-001",
    title: "Regla alfa",
    owner: "Ventas",
    body: "Contenido exclusivo alfa.",
  });
  seedRuleWithCli(betaRoot, {
    id: "REG-BETA-001",
    title: "Beta rule",
    owner: "Sales",
    body: "Beta exclusive content.",
  });
  const betaBefore = snapshotWorkspaceData(betaRoot);
  assertCliIsolation(alphaRoot, betaRoot);
  await assertMcpIsolation(alphaRoot, betaRoot);
  assert.deepEqual(snapshotWorkspaceData(betaRoot), betaBefore);
  assert.equal(existsSync(join(alphaRoot, "norma", "proposals", "P-0002.md")), true);
  assert.equal(existsSync(join(betaRoot, "norma", "proposals", "P-0002.md")), false);
}
