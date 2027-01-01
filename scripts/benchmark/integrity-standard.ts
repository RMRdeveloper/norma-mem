import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

import type { CliResult } from "./binary.ts";
import { hashTree } from "./files.ts";
import { addAssertion, findLeftovers, leftoversClean, parseCheckFromCli, sameStats } from "./integrity-common.ts";
import { cliStep, runStandardCheck } from "./integrity-context.ts";
import type { CaseContext, CheckView, CliCheckOutcome } from "./integrity-types.ts";

export function recordCheckOutcome(ctx: CaseContext, outcome: CliCheckOutcome): void {
  ctx.extra["actual_errors"] = outcome.cliView?.errors ?? [];
  ctx.extra["actual_errors_mcp"] = outcome.mcpView?.errors ?? [];
  ctx.extra["actual_warnings"] = outcome.cliView?.warnings ?? [];
  ctx.extra["actual_stats"] = outcome.cliView?.stats ?? null;
  ctx.extra["primary_before"] = outcome.hashBefore;
  ctx.extra["primary_after"] = outcome.hashAfter;
}

export async function executeStandardCase(ctx: CaseContext): Promise<void> {
  const expectedExit = ctx.caseDef.expected.check_ok ? 0 : 1;
  const outcome = await runStandardCheck(ctx, { expected: ctx.caseDef.expected, expectedExit });
  addAssertion(
    ctx,
    "mutations_changed_workspace",
    ctx.caseDef.mutations.length === 0 || outcome.hashBefore !== ctx.template.initial_state_sha256,
  );
  recordCheckOutcome(ctx, outcome);
}

function zeroStats(stats: Readonly<Record<string, number>>): boolean {
  return sameStats(stats, { rules: 0, active: 0, deprecated: 0, proposals: 0, pending: 0, ledger_entries: 0 });
}

export async function executeUnrecoverableJournal(ctx: CaseContext): Promise<void> {
  const workspace = ctx.workspace;
  const journalPath = join(workspace, "norma", ".decision-pending.json");
  const hashBefore = hashTree(workspace).sha256;
  const standard = await runStandardCheck(ctx, {
    expected: ctx.caseDef.expected,
    expectedExit: 1,
    journalExpected: true,
  });
  addAssertion(
    ctx,
    "journal_unchanged_after_checks",
    standard.hashAfter === hashBefore && existsSync(journalPath),
    `${hashBefore} -> ${standard.hashAfter}`,
  );
  rmSync(journalPath, { force: true });
  const checkResult: CliResult = await cliStep(ctx, { step: "journal_check_after_remove", args: ["check", "--json"] });
  addAssertion(ctx, "journal_check_recovered_exit", checkResult.exitCode === 0 && checkResult.stderr === "");
  const view: CheckView | null = parseCheckFromCli(checkResult);
  addAssertion(
    ctx,
    "journal_check_recovered_ok",
    view?.ok === true && view.errors.length === 0 && zeroStats(view.stats),
    JSON.stringify(view),
  );
  recordCheckOutcome(ctx, { ...standard, hashAfter: hashTree(workspace).sha256 });
  addAssertion(ctx, "journal_no_leftovers_final", leftoversClean(findLeftovers(workspace)));
}
