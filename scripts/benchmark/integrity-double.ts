import { hashTree } from "./files.ts";
import {
  addAssertion,
  findLeftovers,
  leftoversClean,
  parseCheckFromCli,
  parseCheckFromJson,
  readLedgerEntries,
} from "./integrity-common.ts";
import {
  checkFailedDecision,
  checkMcpFailedDecision,
  cliStep,
  compareCheckWithExpected,
  mcpCall,
  openMcp,
  requireRef,
} from "./integrity-context.ts";
import type { CaseContext } from "./integrity-types.ts";
import type { McpClient } from "./mcp-client.ts";

function tokenFrom(result: { readonly isError: boolean; readonly json: unknown }): string {
  const value = result.json as Record<string, unknown> | undefined;
  return typeof value?.["review_token"] === "string" ? value["review_token"] : "";
}

async function doubleApprovalCli(ctx: CaseContext, code: string): Promise<Record<string, unknown>> {
  const revPid = requireRef(ctx, "rev");
  const hashStart = hashTree(ctx.workspace).sha256;
  const first = await cliStep(ctx, {
    step: "double_cli_approve_first",
    args: ["approve", revPid, "--by", "Ana Pérez"],
  });
  addAssertion(ctx, "double_cli_first_ok", first.exitCode === 0 && first.stderr === "");
  const hashAfterFirst = hashTree(ctx.workspace).sha256;
  addAssertion(ctx, "double_cli_first_changed", hashAfterFirst !== hashStart);
  const second = await cliStep(ctx, {
    step: "double_cli_approve_second",
    args: ["approve", revPid, "--by", "Otra Persona"],
  });
  checkFailedDecision(ctx, { label: "double_cli_second_fails", result: second, expectedCode: code });
  addAssertion(ctx, "double_cli_second_unchanged", hashTree(ctx.workspace).sha256 === hashAfterFirst);
  const checkResult = await cliStep(ctx, { step: "double_cli_check", args: ["check", "--json"] });
  addAssertion(ctx, "double_cli_check_exit", checkResult.exitCode === 0 && checkResult.stderr === "");
  const view = parseCheckFromCli(checkResult);
  compareCheckWithExpected(ctx, "double_cli_check", view, ctx.caseDef.expected);
  const entries = readLedgerEntries(ctx.workspace);
  addAssertion(
    ctx,
    "double_cli_ledger_one",
    entries.length === 1 && entries[0]?.["proposal_id"] === revPid && entries[0]?.["action"] === "approve",
  );
  addAssertion(ctx, "double_cli_no_leftovers", leftoversClean(findLeftovers(ctx.workspace)));
  return {
    interface: "cli",
    workspace_sha256_before: hashStart,
    workspace_sha256_after: hashTree(ctx.workspace).sha256,
    workspace_unchanged: false,
    actual_errors: view?.errors ?? [],
    stats: view?.stats ?? null,
  };
}

async function doubleMcpFirstDecision(
  ctx: CaseContext,
  client: McpClient,
  input: { readonly workspace: string; readonly revPid: string; readonly hashStart: string },
): Promise<void> {
  const review1 = await mcpCall(ctx, client, {
    step: "double_mcp_review_first",
    tool: "norma_review_proposal",
    args: { proposal_id: input.revPid },
  });
  const token1 = tokenFrom(review1);
  addAssertion(ctx, "double_mcp_review_first_token", !review1.isError && /^[0-9a-f]{64}$/u.test(token1));
  const approve1 = await mcpCall(ctx, client, {
    step: "double_mcp_approve_first",
    tool: "norma_approve_proposal",
    args: { proposal_id: input.revPid, approved_by: "Ana Pérez", review_token: token1, confirm: true },
  });
  const approved = approve1.json as Record<string, unknown> | undefined;
  addAssertion(
    ctx,
    "double_mcp_first_ok",
    !approve1.isError && approved?.["status"] === "approved" && approved?.["ledger_seq"] === 1,
  );
  addAssertion(ctx, "double_mcp_first_changed", hashTree(input.workspace).sha256 !== input.hashStart);
}

async function doubleMcpSecondAttempt(
  ctx: CaseContext,
  client: McpClient,
  input: { readonly workspace: string; readonly revPid: string; readonly code: string },
): Promise<unknown> {
  const hashAfterFirst = hashTree(input.workspace).sha256;
  const review2 = await mcpCall(ctx, client, {
    step: "double_mcp_review_second",
    tool: "norma_review_proposal",
    args: { proposal_id: input.revPid },
  });
  const token2 = tokenFrom(review2);
  addAssertion(ctx, "double_mcp_review_decided_token", !review2.isError && /^[0-9a-f]{64}$/u.test(token2));
  const approve2 = await mcpCall(ctx, client, {
    step: "double_mcp_approve_second",
    tool: "norma_approve_proposal",
    args: { proposal_id: input.revPid, approved_by: "Otra Persona", review_token: token2, confirm: true },
  });
  checkMcpFailedDecision(ctx, "double_mcp_second_fails", approve2, input.code);
  addAssertion(ctx, "double_mcp_second_unchanged", hashTree(input.workspace).sha256 === hashAfterFirst);
  return readLedgerEntries(input.workspace);
}

async function doubleApprovalMcp(ctx: CaseContext, revPid: string, code: string): Promise<Record<string, unknown>> {
  const workspace = ctx.makeClone("double-mcp");
  const hashStart = hashTree(workspace).sha256;
  const client = await openMcp(ctx, { workspace });
  try {
    await doubleMcpFirstDecision(ctx, client, { workspace, revPid, hashStart });
    await doubleMcpSecondAttempt(ctx, client, { workspace, revPid, code });
    const checkCall = await mcpCall(ctx, client, { step: "double_mcp_check", tool: "norma_check", args: {} });
    addAssertion(ctx, "double_mcp_check_not_isError", !checkCall.isError);
    const view = parseCheckFromJson(checkCall.json);
    compareCheckWithExpected(ctx, "double_mcp_check", view, ctx.caseDef.expected);
    addAssertion(ctx, "double_mcp_no_leftovers", leftoversClean(findLeftovers(workspace)));
    return {
      interface: "mcp",
      workspace_sha256_before: hashStart,
      workspace_sha256_after: hashTree(workspace).sha256,
      workspace_unchanged: false,
      actual_errors: view?.errors ?? [],
      stats: view?.stats ?? null,
    };
  } finally {
    await client.close();
  }
}

export async function caseDoubleApproval(ctx: CaseContext, code: string): Promise<void> {
  const cliScenario = await doubleApprovalCli(ctx, code);
  const revPid = requireRef(ctx, "rev");
  const mcpScenario = await doubleApprovalMcp(ctx, revPid, code);
  ctx.extra["scenarios"] = [cliScenario, mcpScenario];
  ctx.extra["actual_errors"] = [];
  ctx.extra["actual_errors_mcp"] = [];
  ctx.extra["actual_warnings"] = [];
  ctx.extra["actual_stats"] = cliScenario["stats"];
  ctx.extra["primary_before"] = cliScenario["workspace_sha256_before"];
  ctx.extra["primary_after"] = hashTree(ctx.workspace).sha256;
}
