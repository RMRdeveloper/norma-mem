import { join } from "node:path";

import { hashTree, sha256File } from "./files.ts";
import { scenarioB1Mcp } from "./integrity-b1-mcp.ts";
import {
  addAssertion,
  findLeftovers,
  leftoversClean,
  parseCheckFromCli,
  readLedgerEntries,
} from "./integrity-common.ts";
import {
  checkFailedDecision,
  cliStep,
  compareCheckWithExpected,
  proposalFrontmatter,
  requireRef,
} from "./integrity-context.ts";
import { parseFrontmatterObject } from "./integrity-parse.ts";
import { assertStaleDetails } from "./integrity-stale.ts";
import type { CaseContext } from "./integrity-types.ts";

interface B1Progress {
  readonly hashStart: string;
  readonly hashAfterFirst: string;
}

async function b1CliFirst(ctx: CaseContext): Promise<B1Progress> {
  const firstPid = requireRef(ctx, String(ctx.caseDef.refs?.["first"] ?? ""));
  const stalePid = requireRef(ctx, String(ctx.caseDef.refs?.["stale"] ?? ""));
  const ruleId = String(ctx.caseDef.refs?.["rule_id"] ?? "");
  const hashStart = hashTree(ctx.workspace).sha256;
  const firstResult = await cliStep(ctx, {
    step: "b1_cli_approve_first",
    args: ["approve", firstPid, "--by", "Ana Pérez"],
  });
  addAssertion(
    ctx,
    "b1_cli_first_approved",
    firstResult.exitCode === 0 && firstResult.stderr === "",
    `exit=${String(firstResult.exitCode)}`,
  );
  const hashAfterFirst = hashTree(ctx.workspace).sha256;
  addAssertion(ctx, "b1_cli_first_changed_rule", hashAfterFirst !== hashStart);
  const ruleMeta = parseFrontmatterObject(join(ctx.workspace, "norma", "rules", `${ruleId}.md`));
  addAssertion(
    ctx,
    "b1_cli_rule_v2_active",
    ruleMeta?.["version"] === 2 && ruleMeta?.["status"] === "active",
    JSON.stringify({ version: ruleMeta?.["version"], status: ruleMeta?.["status"] }),
  );
  const staleProposal = proposalFrontmatter(ctx.workspace, stalePid);
  const currentSha = sha256File(join(ctx.workspace, "norma", "rules", `${ruleId}.md`));
  addAssertion(
    ctx,
    "b1_cli_stale_base_fields",
    staleProposal?.["base_version"] === 1 &&
      typeof staleProposal?.["base_sha256"] === "string" &&
      staleProposal["base_sha256"] !== currentSha,
    JSON.stringify({
      base_version: staleProposal?.["base_version"],
      base_sha256_matches_current: staleProposal?.["base_sha256"] === currentSha,
    }),
  );
  return { hashStart, hashAfterFirst };
}

async function b1CliStaleCheck(ctx: CaseContext, progress: B1Progress, code: string): Promise<Record<string, unknown>> {
  const stalePid = requireRef(ctx, String(ctx.caseDef.refs?.["stale"] ?? ""));
  const staleResult = await cliStep(ctx, {
    step: "b1_cli_approve_stale",
    args: ["approve", stalePid, "--by", "Ana Pérez"],
  });
  checkFailedDecision(ctx, { label: "b1_cli_stale_fails", result: staleResult, expectedCode: code });
  assertStaleDetails(ctx, "b1_cli_stale", staleResult.stderr, ctx.caseDef.refs ?? {});
  addAssertion(ctx, "b1_cli_failed_attempt_unchanged", hashTree(ctx.workspace).sha256 === progress.hashAfterFirst);
  addAssertion(
    ctx,
    "b1_cli_stale_still_pending",
    proposalFrontmatter(ctx.workspace, stalePid)?.["status"] === "pending",
  );
  const checkResult = await cliStep(ctx, { step: "b1_cli_check", args: ["check", "--json"] });
  addAssertion(
    ctx,
    "b1_cli_check_exit",
    checkResult.exitCode === 0 && checkResult.stderr === "",
    `exit=${String(checkResult.exitCode)}`,
  );
  const view = parseCheckFromCli(checkResult);
  compareCheckWithExpected(ctx, "b1_cli_check", view, ctx.caseDef.expected);
  const entries = readLedgerEntries(ctx.workspace);
  addAssertion(
    ctx,
    "b1_cli_ledger_two",
    entries.length === 2 && entries[1]?.["action"] === "approve" && entries[1]?.["rule_version"] === 2,
  );
  addAssertion(ctx, "b1_cli_no_leftovers", leftoversClean(findLeftovers(ctx.workspace)));
  return {
    interface: "cli",
    workspace_sha256_before: progress.hashStart,
    workspace_sha256_after: hashTree(ctx.workspace).sha256,
    first_proposal: requireRef(ctx, String(ctx.caseDef.refs?.["first"] ?? "")),
    stale_proposal: stalePid,
    actual_errors: view?.errors ?? [],
    stats: view?.stats ?? null,
    workspace_unchanged: false,
  };
}

export async function caseB1(ctx: CaseContext, code: string): Promise<void> {
  const progress = await b1CliFirst(ctx);
  const cli = await b1CliStaleCheck(ctx, progress, code);
  const mcp = await scenarioB1Mcp(ctx, code);
  ctx.extra["scenarios"] = [cli, mcp];
  ctx.extra["actual_errors"] = [];
  ctx.extra["actual_errors_mcp"] = [];
  ctx.extra["actual_warnings"] = [];
  ctx.extra["actual_stats"] = cli["stats"];
  ctx.extra["primary_before"] = progress.hashStart;
  ctx.extra["primary_after"] = hashTree(ctx.workspace).sha256;
}
