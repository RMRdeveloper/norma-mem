import { rmSync } from "node:fs";
import { join } from "node:path";

import { hashTree } from "./files.ts";
import { parseJsonOutput } from "./fixture-state.ts";
import { verifyCliFailClosed, verifyMcpFailClosed } from "./integrity-b3-failures.ts";
import {
  addAssertion,
  findLeftovers,
  leftoversClean,
  parseCheckFromJson,
  readLedgerEntries,
} from "./integrity-common.ts";
import { cliStep, mcpCall, openMcp, requireRef, runStandardCheck } from "./integrity-context.ts";
import { recordCheckOutcome } from "./integrity-standard.ts";
import type { CaseContext, CheckView } from "./integrity-types.ts";
import type { McpClient } from "./mcp-client.ts";

function removeCorruptFiles(ctx: CaseContext, files: readonly string[]): void {
  for (const file of files) {
    const target = file.startsWith("P-")
      ? join(ctx.workspace, "norma", "proposals", file)
      : join(ctx.workspace, "norma", "rules", file);
    rmSync(target, { force: true });
  }
}

async function assertSearchRecovered(ctx: CaseContext): Promise<void> {
  const searchResult = await cliStep(ctx, {
    step: "b3_cli_search_recovered",
    args: ["search", "facturación mensual", "--lang", "es", "--limit", "5", "--json"],
  });
  addAssertion(
    ctx,
    "b3_search_recovered",
    searchResult.exitCode === 0 && searchResult.stderr === "",
    `exit=${String(searchResult.exitCode)}`,
  );
  const parsed = parseJsonOutput(searchResult, "b3_cli_search_recovered");
  const record = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  addAssertion(
    ctx,
    "b3_search_has_results",
    record["not_found"] === false && Array.isArray(record["results"]) && record["results"].length > 0,
  );
}

function reviewTokenFrom(result: { readonly isError: boolean; readonly json: unknown }): string {
  const reviewRecord = result.json as Record<string, unknown> | undefined;
  return typeof reviewRecord?.["review_token"] === "string" ? reviewRecord["review_token"] : "";
}

interface RecoveredReview {
  readonly token: string;
  readonly json: unknown;
}

async function reviewRecovered(ctx: CaseContext, client: McpClient, revPid: string): Promise<RecoveredReview> {
  const reviewResult = await mcpCall(ctx, client, {
    step: "b3_mcp_review_recovered",
    tool: "norma_review_proposal",
    args: { proposal_id: revPid },
  });
  const token = reviewTokenFrom(reviewResult);
  addAssertion(ctx, "b3_review_recovered", !reviewResult.isError && /^[0-9a-f]{64}$/u.test(token));
  return { token, json: reviewResult.json };
}

async function verifyProposalRecovery(
  ctx: CaseContext,
  client: McpClient,
  revPid: string,
  reviewJson: unknown,
): Promise<void> {
  const proposal = (reviewJson as Record<string, unknown> | undefined)?.["proposal"] as
    | Record<string, unknown>
    | undefined;
  addAssertion(ctx, "b3_rev_still_pending", proposal?.["status"] === "pending");
  const checkRecovered = await mcpCall(ctx, client, { step: "b3_mcp_check_recovered", tool: "norma_check", args: {} });
  addAssertion(ctx, "b3_mcp_check_recovered_not_isError", !checkRecovered.isError);
  const view: CheckView | null = parseCheckFromJson(checkRecovered.json);
  addAssertion(ctx, "b3_check_recovered_ok", view?.ok === true && view.errors.length === 0, JSON.stringify(view));
  const stats = view?.stats ?? {};
  addAssertion(
    ctx,
    "b3_check_recovered_stats",
    stats["rules"] === 1 &&
      stats["active"] === 1 &&
      stats["proposals"] === 2 &&
      stats["pending"] === 1 &&
      stats["ledger_entries"] === 1,
    JSON.stringify(stats),
  );
  const cliRecovered = await cliStep(ctx, { step: "b3_cli_check_recovered", args: ["check", "--json"] });
  addAssertion(ctx, "b3_cli_check_recovered_ok", cliRecovered.exitCode === 0 && cliRecovered.stderr === "");
}

async function verifyRuleRecovery(ctx: CaseContext, client: McpClient, revPid: string, token: string): Promise<void> {
  const newRuleId = String(ctx.caseDef.refs?.["rule_id"] ?? "REG-FAC-002");
  const approveRecovered = await mcpCall(ctx, client, {
    step: "b3_mcp_approve_recovered",
    tool: "norma_approve_proposal",
    args: { proposal_id: revPid, approved_by: "Ana Pérez", review_token: token, confirm: true },
  });
  const approved = approveRecovered.json as Record<string, unknown> | undefined;
  addAssertion(
    ctx,
    "b3_approve_recovered",
    !approveRecovered.isError &&
      approved?.["status"] === "approved" &&
      approved?.["rule_id"] === newRuleId &&
      approved?.["ledger_seq"] === 2,
    `isError=${String(approveRecovered.isError)}`,
  );
  const checkRecovered = await mcpCall(ctx, client, { step: "b3_mcp_check_recovered", tool: "norma_check", args: {} });
  const view: CheckView | null = parseCheckFromJson(checkRecovered.json);
  addAssertion(ctx, "b3_check_recovered_ok", view?.ok === true && view.errors.length === 0, JSON.stringify(view));
  const stats = view?.stats ?? {};
  addAssertion(
    ctx,
    "b3_check_recovered_stats",
    stats["rules"] === 2 &&
      stats["active"] === 2 &&
      stats["proposals"] === 2 &&
      stats["pending"] === 0 &&
      stats["ledger_entries"] === 2,
    JSON.stringify(stats),
  );
  const cliRecovered = await cliStep(ctx, { step: "b3_cli_check_recovered", args: ["check", "--json"] });
  addAssertion(ctx, "b3_cli_check_recovered_ok", cliRecovered.exitCode === 0 && cliRecovered.stderr === "");
  const ledgerFinal = readLedgerEntries(ctx.workspace);
  addAssertion(
    ctx,
    "b3_ledger_final_two",
    ledgerFinal.length === 2 && ledgerFinal[1]?.["rule_id"] === newRuleId && ledgerFinal[1]?.["rule_version"] === 1,
  );
}

async function verifyRecovery(ctx: CaseContext, revPid: string, isProposalCase: boolean): Promise<void> {
  await assertSearchRecovered(ctx);
  const client = await openMcp(ctx, { workspace: ctx.workspace });
  try {
    const reviewResult = await reviewRecovered(ctx, client, revPid);
    if (isProposalCase) {
      await verifyProposalRecovery(ctx, client, revPid, reviewResult.json);
    } else {
      await verifyRuleRecovery(ctx, client, revPid, reviewResult.token);
    }
  } finally {
    await client.close();
  }
  addAssertion(ctx, "b3_no_leftovers_final", leftoversClean(findLeftovers(ctx.workspace)));
}

export async function executeUnreadable(ctx: CaseContext, isProposalCase: boolean): Promise<void> {
  const workspace = ctx.workspace;
  const files = ctx.caseDef.unreadable_files ?? [];
  const hashCorrupt = hashTree(workspace).sha256;
  const standard = await runStandardCheck(ctx, { expected: ctx.caseDef.expected, expectedExit: 1 });
  addAssertion(ctx, "unreadable_check_readonly_cli", standard.hashAfter === hashCorrupt);
  const revPid = requireRef(ctx, "rev");
  await verifyCliFailClosed(ctx, files, revPid);
  const client = await openMcp(ctx, { workspace });
  try {
    await verifyMcpFailClosed(ctx, client, files, revPid);
  } finally {
    await client.close();
  }
  removeCorruptFiles(ctx, files);
  await verifyRecovery(ctx, revPid, isProposalCase);
  recordCheckOutcome(ctx, { ...standard, hashAfter: hashTree(workspace).sha256 });
}
