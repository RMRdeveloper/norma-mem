import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sha256Hex, verifyLedger } from "#core/ledger.ts";

import { parseJson, runNorma } from "./cli-helpers.ts";
import { assertCreateReviewGate } from "./e2e-cli-mcp-guards.ts";
import {
  ORIGINAL_BODY,
  RETIRED_BODY,
  UPDATED_BODY,
  type ApprovedProposal,
  type ContextResult,
  type CreatedProposal,
  type GetResult,
  type ListedProposals,
  type Locale,
  type RejectedProposal,
  type ReviewedProposal,
  type RuleJson,
  type SearchResult,
} from "./e2e-cli-mcp-types.ts";
import { mcpCheckReport, runCliCheckJson } from "./f7-helpers.ts";
import { requireOk } from "./helpers.ts";
import { callToolJson, callToolText, type McpSession } from "./mcp-helpers.ts";

function localized(locale: Locale, spanish: RegExp, english: RegExp): RegExp {
  return locale === "es" ? spanish : english;
}

function ruleFilePath(root: string): string {
  return join(root, "norma", "rules", "REG-E2E-001.md");
}

function ledgerPath(root: string): string {
  return join(root, "norma", "ledger.jsonl");
}

function cliJson<T>(root: string, args: readonly string[]): T {
  const result = runNorma(args, { cwd: root });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  return parseJson<T>(result.stdout);
}

function assertPendingProposalInCli(root: string): void {
  const pending = cliJson<readonly { readonly id: string; readonly status: string }[]>(root, ["review", "--json"]);
  assert.deepEqual(
    pending.map((summary) => [summary.id, summary.status]),
    [["P-0001", "pending"]],
  );
  const detail = cliJson<{ readonly id: string; readonly status: string; readonly diff?: string }>(root, [
    "review",
    "P-0001",
    "--json",
  ]);
  assert.equal(detail.id, "P-0001");
  assert.equal(detail.status, "pending");
  assert.equal(Object.hasOwn(detail, "diff"), false);
  const check = runCliCheckJson(root).report;
  assert.equal(check.ok, true);
  assert.deepEqual(check.stats, { rules: 0, active: 0, deprecated: 0, proposals: 1, pending: 1, ledger_entries: 0 });
}

async function assertApprovedRuleInCli(session: McpSession, root: string): Promise<void> {
  const shown = cliJson<RuleJson>(root, ["show", "REG-E2E-001", "--json"]);
  assert.deepEqual(
    { status: shown.status, version: shown.version, owner: shown.owner, by: shown.approved_by, body: shown.body },
    { status: "active", version: 1, owner: "Ventas", by: "Ana Pérez", body: ORIGINAL_BODY },
  );
  assert.deepEqual(shown.tags, ["descuentos"]);
  assert.deepEqual(shown.scope, ["api"]);
  assert.deepEqual(shown.relations, []);
  assert.equal(shown.source, null);
  assert.equal(shown.path, "norma/rules/REG-E2E-001.md");
  const cliCheck = runCliCheckJson(root).report;
  assert.equal(cliCheck.ok, true);
  assert.deepEqual(cliCheck.stats, { rules: 1, active: 1, deprecated: 0, proposals: 1, pending: 0, ledger_entries: 1 });
  assert.deepEqual(await mcpCheckReport(session), cliCheck);
}

export async function assertCreateReviewAndApprove(session: McpSession, root: string, locale: Locale): Promise<void> {
  const created = await callToolJson<CreatedProposal>(session, "norma_propose_change", {
    kind: "create",
    rule_id: "REG-E2E-001",
    title: "Descuento máximo",
    owner: "Ventas",
    tags: ["descuentos"],
    scope: ["api"],
    body: ORIGINAL_BODY,
  });
  assert.deepEqual(
    { id: created.proposal_id, status: created.status, rule: created.rule_id, kind: created.kind, file: created.file },
    { id: "P-0001", status: "pending", rule: "REG-E2E-001", kind: "create", file: "norma/proposals/P-0001.md" },
  );
  assert.match(created.message, localized(locale, /^Propuesta creada\./u, /^Proposal created\./u));
  assertPendingProposalInCli(root);
  const reviewToken = await assertCreateReviewGate(session, root);
  const approved = await callToolJson<ApprovedProposal>(session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    review_token: reviewToken,
    confirm: true,
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.rule_version, 1);
  assert.equal(approved.file, "norma/rules/REG-E2E-001.md");
  assert.equal(approved.ledger_seq, 1);
  assert.match(
    approved.message,
    localized(locale, /^Regla REG-E2E-001 creada en v1/u, /^Rule REG-E2E-001 created at v1/u),
  );
  await assertApprovedRuleInCli(session, root);
}

export async function assertCliUpdateAndMcpReject(session: McpSession, root: string, locale: Locale): Promise<void> {
  const proposed = runNorma(["propose", "--kind", "update", "--id", "REG-E2E-001", "--body", UPDATED_BODY], {
    cwd: root,
  });
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.match(proposed.stdout, /P-0002/u);
  const listed = await callToolJson<ListedProposals>(session, "norma_list_proposals", {});
  assert.equal(listed.count, 1);
  assert.deepEqual(
    listed.proposals.map((proposal) => [proposal.proposal_id, proposal.kind, proposal.status]),
    [["P-0002", "update", "pending"]],
  );
  const reviewed = await callToolJson<ReviewedProposal>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assert.equal(reviewed.proposal.status, "pending");
  assert.equal(reviewed.current_rule?.version, 1);
  assert.equal(reviewed.current_rule?.body, ORIGINAL_BODY);
  assert.match(
    reviewed.diff ?? "",
    localized(locale, /--- actual\n\+\+\+ propuesto/u, /--- current\n\+\+\+ proposed/u),
  );
  assert.match(reviewed.diff ?? "", /15 %/u);
  assert.match(reviewed.diff ?? "", /20 %/u);
  assert.equal(reviewed.next_steps.length, 3);
  assert.match(reviewed.next_steps[0] ?? "", localized(locale, /Muestra a la persona/u, /Show the person/u));
  const ruleBeforeReject = readFileSync(ruleFilePath(root), "utf8");
  const reason = locale === "es" ? "Falta aprobación de dirección" : "Missing management approval";
  const rejected = await callToolJson<RejectedProposal>(session, "norma_reject_proposal", {
    proposal_id: "P-0002",
    rejected_by: "Ana Pérez",
    review_token: reviewed.review_token,
    reason,
    confirm: true,
  });
  assert.deepEqual(
    { id: rejected.proposal_id, status: rejected.status, seq: rejected.ledger_seq },
    { id: "P-0002", status: "rejected", seq: 2 },
  );
  assert.match(rejected.message, localized(locale, /^Propuesta P-0002 rechazada/u, /^Proposal P-0002 rejected/u));
  const rejectedCli = cliJson<{ readonly status: string; readonly decided_by: string; readonly decision_note: string }>(
    root,
    ["review", "P-0002", "--json"],
  );
  assert.equal(rejectedCli.status, "rejected");
  assert.equal(rejectedCli.decided_by, "Ana Pérez");
  assert.equal(rejectedCli.decision_note, reason);
  assert.equal(readFileSync(ruleFilePath(root), "utf8"), ruleBeforeReject);
  const check = runCliCheckJson(root).report;
  assert.equal(check.ok, true);
  assert.deepEqual(check.stats, { rules: 1, active: 1, deprecated: 0, proposals: 2, pending: 0, ledger_entries: 2 });
}

export async function assertCliDeprecateAndMcpApprove(
  session: McpSession,
  root: string,
  locale: Locale,
): Promise<void> {
  const proposed = runNorma(["propose", "--kind", "deprecate", "--id", "REG-E2E-001", "--body", RETIRED_BODY], {
    cwd: root,
  });
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.match(proposed.stdout, /P-0003/u);
  const pending = await callToolJson<ListedProposals>(session, "norma_list_proposals", { status: "pending" });
  assert.equal(pending.count, 1);
  assert.deepEqual(
    pending.proposals.map((proposal) => [proposal.proposal_id, proposal.kind]),
    [["P-0003", "deprecate"]],
  );
  const reviewed = await callToolJson<ReviewedProposal>(session, "norma_review_proposal", { proposal_id: "P-0003" });
  assert.equal(reviewed.proposal.kind, "deprecate");
  assert.equal(Object.hasOwn(reviewed, "diff"), false);
  assert.equal(reviewed.current_rule?.body, ORIGINAL_BODY);
  assert.match(reviewed.next_steps[0] ?? "", localized(locale, /Muestra a la persona/u, /Show the person/u));
  const approved = await callToolJson<ApprovedProposal>(session, "norma_approve_proposal", {
    proposal_id: "P-0003",
    approved_by: "Ana Pérez",
    review_token: reviewed.review_token,
    confirm: true,
  });
  assert.deepEqual(
    { status: approved.status, version: approved.rule_version, seq: approved.ledger_seq },
    { status: "approved", version: 2, seq: 3 },
  );
  assert.match(
    approved.message,
    localized(locale, /^Regla REG-E2E-001 deprecada a v2/u, /^Rule REG-E2E-001 deprecated at v2/u),
  );
  const got = await callToolJson<GetResult>(session, "norma_get_rule", { rule_id: "REG-E2E-001" });
  assert.deepEqual(
    { status: got.meta.status, version: got.meta.version, owner: got.meta.owner, body: got.body },
    { status: "deprecated", version: 2, owner: "Ventas", body: ORIGINAL_BODY },
  );
  assertDeprecatedRuleVisibleInCli(root);
}

function assertDeprecatedRuleVisibleInCli(root: string): void {
  const shown = cliJson<RuleJson>(root, ["show", "REG-E2E-001", "--json"]);
  assert.equal(shown.status, "deprecated");
  assert.equal(shown.version, 2);
  assert.equal(shown.body, ORIGINAL_BODY);
  const listed = cliJson<{ readonly total: number; readonly rules: readonly { readonly id: string }[] }>(root, [
    "list",
    "--status",
    "deprecated",
    "--json",
  ]);
  assert.equal(listed.total, 1);
  assert.equal(listed.rules[0]?.id, "REG-E2E-001");
}

async function assertDeprecatedQueries(session: McpSession, root: string, locale: Locale): Promise<void> {
  const defaultCliSearch = cliJson<SearchResult>(root, ["search", "descuento", "--json"]);
  assert.deepEqual(defaultCliSearch.results, []);
  assert.equal(defaultCliSearch.not_found, true);
  const defaultMcpSearch = await callToolJson<SearchResult>(session, "norma_search_rules", { query: "descuento" });
  assert.deepEqual(defaultMcpSearch.results, []);
  assert.equal(defaultMcpSearch.not_found, true);
  assert.match(
    defaultMcpSearch.message ?? "",
    localized(
      locale,
      /No hay reglas en la memoria para esta consulta/u,
      /There are no rules in memory for this query/u,
    ),
  );
  const mcpSearchAll = await callToolJson<SearchResult>(session, "norma_search_rules", {
    query: "descuento",
    include_deprecated: true,
  });
  assert.equal(mcpSearchAll.not_found, false);
  assert.deepEqual(
    mcpSearchAll.results.map((hit) => hit.id),
    ["REG-E2E-001"],
  );
  const cliSearchAll = cliJson<SearchResult>(root, ["search", "descuento", "--include-deprecated", "--json"]);
  assert.deepEqual(
    cliSearchAll.results.map((hit) => hit.id),
    ["REG-E2E-001"],
  );
  const cliContext = cliJson<ContextResult>(root, ["context", "descuento", "--json"]);
  assert.equal(cliContext.not_found, true);
  assert.deepEqual(cliContext.results, []);
  const mcpContext = await callToolText(session, "norma_context", { task: "descuento" });
  assert.match(
    mcpContext,
    localized(locale, /No hay reglas en la memoria para esta tarea/u, /There are no rules in memory for this task/u),
  );
}

async function assertFinalLedgerAndCheck(session: McpSession, root: string): Promise<string> {
  const cliCheck = runCliCheckJson(root).report;
  assert.deepEqual(await mcpCheckReport(session), cliCheck);
  assert.equal(cliCheck.ok, true);
  assert.deepEqual(cliCheck.errors, []);
  assert.deepEqual(cliCheck.warnings, []);
  assert.deepEqual(cliCheck.stats, { rules: 1, active: 0, deprecated: 1, proposals: 3, pending: 0, ledger_entries: 3 });
  const ruleText = readFileSync(ruleFilePath(root), "utf8");
  const ledgerLines = readFileSync(ledgerPath(root), "utf8").trimEnd().split("\n");
  const verified = requireOk(verifyLedger(ledgerLines));
  assert.deepEqual(
    verified.entries.map((entry) => [entry.seq, entry.action, entry.proposal_id, entry.by]),
    [
      [1, "approve", "P-0001", "Ana Pérez"],
      [2, "reject", "P-0002", "Ana Pérez"],
      [3, "approve", "P-0003", "Ana Pérez"],
    ],
  );
  assert.equal(verified.entries.at(-1)?.rule_sha256, sha256Hex(ruleText));
  return ruleText;
}

export async function assertFinalQueriesAndLedger(session: McpSession, root: string, locale: Locale): Promise<string> {
  await assertDeprecatedQueries(session, root, locale);
  return assertFinalLedgerAndCheck(session, root);
}
