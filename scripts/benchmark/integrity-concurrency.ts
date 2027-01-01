import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";

import type { CliResult } from "./binary.ts";
import { environmentError } from "./errors.ts";
import { hashTree } from "./files.ts";
import {
  addAssertion,
  findLeftovers,
  leftoversClean,
  parseCheckFromCli,
  readLedgerEntries,
  roundMs,
} from "./integrity-common.ts";
import { cliStepIn, compareCheckWithExpected, proposalFrontmatter } from "./integrity-context.ts";
import type { CaseContext } from "./integrity-types.ts";
import type { IntegrityConcurrentDecisions } from "./types.ts";

interface SettledDecision {
  readonly ref: string;
  readonly action: "approve" | "reject";
  readonly result: CliResult;
  readonly finishedAt: number;
}

function ruleIdForRef(ctx: CaseContext, ref: string): string {
  const action = ctx.definition.actions.find((candidate) => candidate.op === "propose_create" && candidate.ref === ref);
  return action !== undefined && "rule_id" in action && typeof action.rule_id === "string" ? action.rule_id : "";
}

async function launchDecision(
  ctx: CaseContext,
  input: {
    readonly workspace: string;
    readonly rep: number;
    readonly ref: string;
    readonly action: "approve" | "reject";
    readonly decisions: IntegrityConcurrentDecisions;
  },
): Promise<SettledDecision> {
  const pid = ctx.refs[input.ref] ?? "";
  const args =
    input.action === "approve"
      ? ["approve", pid, "--by", input.decisions.approve_by]
      : ["reject", pid, "--by", input.decisions.reject_by, "--reason", input.decisions.reject_reason];
  const result = await cliStepIn(ctx, input.workspace, {
    step: `concurrent_rep${String(input.rep)}_${input.action}_${input.ref}`,
    args,
  });
  return { ref: input.ref, action: input.action, result, finishedAt: performance.now() };
}

function launchAllDecisions(
  ctx: CaseContext,
  input: {
    readonly workspace: string;
    readonly rep: number;
    readonly decisions: IntegrityConcurrentDecisions;
  },
): Promise<SettledDecision[]> {
  const approveTasks = input.decisions.approve.map((ref) =>
    launchDecision(ctx, {
      workspace: input.workspace,
      rep: input.rep,
      ref,
      action: "approve",
      decisions: input.decisions,
    }),
  );
  const rejectTasks = input.decisions.reject.map((ref) =>
    launchDecision(ctx, {
      workspace: input.workspace,
      rep: input.rep,
      ref,
      action: "reject",
      decisions: input.decisions,
    }),
  );
  return Promise.all([...approveTasks, ...rejectTasks]);
}

function verifyLedgerSeq(ctx: CaseContext, workspace: string, rep: number): void {
  const entries = readLedgerEntries(workspace);
  const seq = entries.map((entry) => entry["seq"]);
  addAssertion(
    ctx,
    `concurrent_rep${String(rep)}_seq`,
    JSON.stringify(seq) === JSON.stringify([1, 2, 3, 4, 5, 6]),
    JSON.stringify(seq),
  );
  const proposalIds = entries.map((entry) => entry["proposal_id"]);
  addAssertion(
    ctx,
    `concurrent_rep${String(rep)}_unique_decisions`,
    new Set(proposalIds).size === 6 && proposalIds.length === 6,
  );
}

function verifyProposalStatuses(
  ctx: CaseContext,
  input: { readonly workspace: string; readonly rep: number; readonly decisions: IntegrityConcurrentDecisions },
): void {
  const { workspace, rep, decisions } = input;
  const presentRules = readdirSync(join(workspace, "norma", "rules"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => name.slice(0, -3))
    .toSorted();
  const expectedRules = decisions.approve.map((ref) => ruleIdForRef(ctx, ref)).toSorted();
  addAssertion(
    ctx,
    `concurrent_rep${String(rep)}_rules`,
    JSON.stringify(presentRules) === JSON.stringify(expectedRules),
    JSON.stringify(presentRules),
  );
  for (const ref of decisions.approve) {
    const status = proposalFrontmatter(workspace, ctx.refs[ref] ?? "")?.["status"];
    addAssertion(ctx, `concurrent_rep${String(rep)}_${ref}_approved`, status === "approved", String(status));
  }
  for (const ref of decisions.reject) {
    const status = proposalFrontmatter(workspace, ctx.refs[ref] ?? "")?.["status"];
    addAssertion(ctx, `concurrent_rep${String(rep)}_${ref}_rejected`, status === "rejected", String(status));
    const ruleId = ruleIdForRef(ctx, ref);
    addAssertion(
      ctx,
      `concurrent_rep${String(rep)}_${ref}_no_rule`,
      ruleId !== "" && !existsSync(join(workspace, "norma", "rules", `${ruleId}.md`)),
    );
  }
}

async function recordRepetitionResult(
  ctx: CaseContext,
  input: {
    readonly workspace: string;
    readonly rep: number;
    readonly hashStart: string;
    readonly settled: readonly SettledDecision[];
  },
): Promise<Record<string, unknown>> {
  const checkResult = await cliStepIn(ctx, input.workspace, {
    step: `concurrent_rep${String(input.rep)}_check`,
    args: ["check", "--json"],
  });
  addAssertion(
    ctx,
    `concurrent_rep${String(input.rep)}_check_exit`,
    checkResult.exitCode === 0 && checkResult.stderr === "",
  );
  const view = parseCheckFromCli(checkResult);
  compareCheckWithExpected(ctx, `concurrent_rep${String(input.rep)}_check`, view, ctx.caseDef.expected);
  const leftovers = findLeftovers(input.workspace);
  addAssertion(
    ctx,
    `concurrent_rep${String(input.rep)}_no_leftovers`,
    leftoversClean(leftovers),
    JSON.stringify(leftovers),
  );
  const hashAfter = hashTree(input.workspace).sha256;
  const allOk = input.settled.every(
    (item) => item.result.exitCode === 0 && item.result.stderr === "" && !item.result.timedOut,
  );
  return {
    rep: input.rep,
    pass: allOk && view?.ok === true && leftoversClean(leftovers),
    completion_order: [...input.settled]
      .toSorted((a, b) => a.finishedAt - b.finishedAt)
      .map((item) => `${item.action}:${item.ref}`),
    durations_ms: Object.fromEntries(
      input.settled.map((item) => [`${item.action}:${item.ref}`, roundMs(item.result.durationMs)]),
    ),
    workspace_sha256_before: input.hashStart,
    workspace_sha256_after: hashAfter,
    actual_errors: view?.errors ?? [],
    stats: view?.stats ?? null,
  };
}

interface RepetitionState {
  readonly decisions: IntegrityConcurrentDecisions;
  readonly repetitions: Record<string, unknown>[];
  lastStats: Readonly<Record<string, number>> | null;
  lastBefore: string;
  lastAfter: string;
}

async function executeRepetition(
  ctx: CaseContext,
  input: { readonly rep: number; readonly total: number; readonly state: RepetitionState },
): Promise<void> {
  const workspace = ctx.makeClone(`concurrent-rep-${String(input.rep)}`);
  const hashStart = hashTree(workspace).sha256;
  const settled = await launchAllDecisions(ctx, { workspace, rep: input.rep, decisions: input.state.decisions });
  const allOk = settled.every(
    (item) => item.result.exitCode === 0 && item.result.stderr === "" && !item.result.timedOut,
  );
  addAssertion(ctx, `concurrent_rep${String(input.rep)}_all_ok`, allOk);
  verifyLedgerSeq(ctx, workspace, input.rep);
  verifyProposalStatuses(ctx, { workspace, rep: input.rep, decisions: input.state.decisions });
  const record = await recordRepetitionResult(ctx, { workspace, rep: input.rep, hashStart, settled });
  input.state.repetitions.push(record);
  input.state.lastStats = record["stats"] as Readonly<Record<string, number>> | null;
  input.state.lastBefore = hashStart;
  input.state.lastAfter = String(record["workspace_sha256_after"]);
  if (input.rep < input.total) {
    await executeRepetition(ctx, { rep: input.rep + 1, total: input.total, state: input.state });
  }
  if (input.rep === 1) {
    ctx.extra["repetitions"] = input.state.repetitions;
    ctx.extra["actual_errors"] = [];
    ctx.extra["actual_errors_mcp"] = [];
    ctx.extra["actual_warnings"] = [];
    ctx.extra["actual_stats"] = input.state.lastStats;
    ctx.extra["primary_before"] = input.state.lastBefore;
    ctx.extra["primary_after"] = input.state.lastAfter;
  }
}

export async function caseConcurrent(ctx: CaseContext): Promise<void> {
  const decisions = ctx.caseDef.decisions;
  if (decisions === undefined) {
    throw environmentError("integrity_missing_decisions", "concurrent_decisions requires decisions data");
  }
  const state: RepetitionState = {
    decisions,
    repetitions: [],
    lastStats: null,
    lastBefore: ctx.template.initial_state_sha256,
    lastAfter: ctx.template.initial_state_sha256,
  };
  await executeRepetition(ctx, { rep: 1, total: ctx.caseDef.repetitions ?? 3, state });
}
