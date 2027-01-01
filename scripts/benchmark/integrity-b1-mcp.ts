import { join } from "node:path";

import { hashTree } from "./files.ts";
import { addAssertion, findLeftovers, leftoversClean, parseCheckFromJson } from "./integrity-common.ts";
import {
  checkMcpFailedDecision,
  compareCheckWithExpected,
  mcpCall,
  openMcp,
  proposalFrontmatter,
  requireRef,
} from "./integrity-context.ts";
import { parseFrontmatterObject } from "./integrity-parse.ts";
import { assertStaleDetails } from "./integrity-stale.ts";
import type { CaseContext } from "./integrity-types.ts";
import type { McpClient } from "./mcp-client.ts";

function tokenFrom(result: { readonly isError: boolean; readonly json: unknown }): string {
  const value = result.json as Record<string, unknown> | undefined;
  return typeof value?.["review_token"] === "string" ? value["review_token"] : "";
}

async function b1McpApproveFirst(
  ctx: CaseContext,
  client: McpClient,
  input: { readonly workspace: string; readonly firstPid: string; readonly hashStart: string },
): Promise<void> {
  const reviewFirst = await mcpCall(ctx, client, {
    step: "b1_mcp_review_first",
    tool: "norma_review_proposal",
    args: { proposal_id: input.firstPid },
  });
  const token1 = tokenFrom(reviewFirst);
  addAssertion(ctx, "b1_mcp_review_first_token", !reviewFirst.isError && /^[0-9a-f]{64}$/u.test(token1));
  const approveFirst = await mcpCall(ctx, client, {
    step: "b1_mcp_approve_first",
    tool: "norma_approve_proposal",
    args: { proposal_id: input.firstPid, approved_by: "Ana Pérez", review_token: token1, confirm: true },
  });
  const approveJson = approveFirst.json as Record<string, unknown> | undefined;
  addAssertion(
    ctx,
    "b1_mcp_first_approved",
    !approveFirst.isError && approveJson?.["status"] === "approved" && approveJson?.["rule_version"] === 2,
  );
  addAssertion(ctx, "b1_mcp_first_changed_rule", hashTree(input.workspace).sha256 !== input.hashStart);
}

async function b1McpFailedStale(
  ctx: CaseContext,
  client: McpClient,
  input: { readonly workspace: string; readonly stalePid: string; readonly ruleId: string; readonly code: string },
): Promise<unknown> {
  const hashAfterFirst = hashTree(input.workspace).sha256;
  const reviewStale = await mcpCall(ctx, client, {
    step: "b1_mcp_review_stale",
    tool: "norma_review_proposal",
    args: { proposal_id: input.stalePid },
  });
  const token2 = tokenFrom(reviewStale);
  addAssertion(ctx, "b1_mcp_review_stale_token", !reviewStale.isError && /^[0-9a-f]{64}$/u.test(token2));
  const approveStale = await mcpCall(ctx, client, {
    step: "b1_mcp_approve_stale",
    tool: "norma_approve_proposal",
    args: { proposal_id: input.stalePid, approved_by: "Ana Pérez", review_token: token2, confirm: true },
  });
  checkMcpFailedDecision(ctx, "b1_mcp_stale_fails", approveStale, input.code);
  assertStaleDetails(ctx, "b1_mcp_stale", approveStale.text, ctx.caseDef.refs ?? {});
  addAssertion(ctx, "b1_mcp_failed_attempt_unchanged", hashTree(input.workspace).sha256 === hashAfterFirst);
  addAssertion(
    ctx,
    "b1_mcp_stale_still_pending",
    proposalFrontmatter(input.workspace, input.stalePid)?.["status"] === "pending",
  );
  const ruleMeta = parseFrontmatterObject(join(input.workspace, "norma", "rules", `${input.ruleId}.md`));
  addAssertion(ctx, "b1_mcp_rule_v2_intact", ruleMeta?.["version"] === 2 && ruleMeta?.["status"] === "active");
  const checkCall = await mcpCall(ctx, client, { step: "b1_mcp_check", tool: "norma_check", args: {} });
  const view = parseCheckFromJson(checkCall.json);
  addAssertion(ctx, "b1_mcp_check_not_isError", !checkCall.isError);
  compareCheckWithExpected(ctx, "b1_mcp_check", view, ctx.caseDef.expected);
  addAssertion(ctx, "b1_mcp_no_leftovers", leftoversClean(findLeftovers(input.workspace)));
  return view?.errors ?? [];
}

export async function scenarioB1Mcp(ctx: CaseContext, code: string): Promise<Record<string, unknown>> {
  const workspace = ctx.makeClone("b1-mcp");
  const firstPid = requireRef(ctx, String(ctx.caseDef.refs?.["first"] ?? ""));
  const stalePid = requireRef(ctx, String(ctx.caseDef.refs?.["stale"] ?? ""));
  const ruleId = String(ctx.caseDef.refs?.["rule_id"] ?? "");
  const hashStart = hashTree(workspace).sha256;
  const client = await openMcp(ctx, { workspace });
  try {
    await b1McpApproveFirst(ctx, client, { workspace, firstPid, hashStart });
    const errors = await b1McpFailedStale(ctx, client, { workspace, stalePid, ruleId, code });
    return {
      interface: "mcp",
      workspace_sha256_before: hashStart,
      workspace_sha256_after: hashTree(workspace).sha256,
      first_proposal: firstPid,
      stale_proposal: stalePid,
      actual_errors: errors,
      stats: null,
      workspace_unchanged: false,
    };
  } finally {
    await client.close();
  }
}
