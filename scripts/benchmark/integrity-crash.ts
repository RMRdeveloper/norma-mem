import { existsSync } from "node:fs";
import { join } from "node:path";

import type { CliResult } from "./binary.ts";
import { hashTree } from "./files.ts";
import {
  addAssertion,
  findLeftovers,
  leftoversClean,
  parseCheckFromCli,
  readLedgerEntries,
  readLedgerLinesText,
} from "./integrity-common.ts";
import { cliStep, compareCheckWithExpected, proposalFrontmatter, requireRef } from "./integrity-context.ts";
import { crashEnv, journalRuleIsNull, recordCrashView } from "./integrity-crash-helpers.ts";
import { parseFrontmatterObject } from "./integrity-parse.ts";
import type { CaseContext, CheckView } from "./integrity-types.ts";

function assertCrashAfterRuleState(
  ctx: CaseContext,
  input: { readonly revPid: string; readonly ruleId: string; readonly crash: CliResult },
): void {
  const workspace = ctx.workspace;
  addAssertion(
    ctx,
    "crash_nonzero",
    input.crash.exitCode !== 0 && !input.crash.timedOut,
    `exit=${String(input.crash.exitCode)} signal=${String(input.crash.signal)}`,
  );
  addAssertion(ctx, "crash_stdout_empty", input.crash.stdout === "");
  const afterCrash = findLeftovers(workspace);
  addAssertion(ctx, "crash_rule_written", existsSync(join(workspace, "norma", "rules", `${input.ruleId}.md`)));
  addAssertion(ctx, "crash_ledger_empty", readLedgerLinesText(workspace).length === 0);
  addAssertion(ctx, "crash_proposal_pending", proposalFrontmatter(workspace, input.revPid)?.["status"] === "pending");
  addAssertion(
    ctx,
    "crash_lock_and_journal_present",
    afterCrash.lock && afterCrash.journal,
    JSON.stringify(afterCrash),
  );
}

function assertCrashAfterRuleRecovered(
  ctx: CaseContext,
  input: { readonly revPid: string; readonly ruleId: string },
): void {
  const workspace = ctx.workspace;
  const entries = readLedgerEntries(workspace);
  addAssertion(
    ctx,
    "crash_recovered_ledger",
    entries.length === 1 &&
      entries[0]?.["action"] === "approve" &&
      entries[0]?.["proposal_id"] === input.revPid &&
      entries[0]?.["rule_id"] === input.ruleId &&
      entries[0]?.["rule_version"] === 1,
  );
  addAssertion(
    ctx,
    "crash_recovered_proposal_approved",
    proposalFrontmatter(workspace, input.revPid)?.["status"] === "approved",
  );
  const ruleMeta = parseFrontmatterObject(join(workspace, "norma", "rules", `${input.ruleId}.md`));
  addAssertion(ctx, "crash_recovered_rule_v1", ruleMeta?.["version"] === 1 && ruleMeta?.["status"] === "active");
  addAssertion(ctx, "crash_recovered_no_leftovers", leftoversClean(findLeftovers(workspace)));
}

async function secondCheckUnchanged(
  ctx: CaseContext,
  input: { readonly label: string; readonly hashRecovered: string },
): Promise<CheckView | null> {
  const check2 = await cliStep(ctx, { step: `${input.label}_check_second`, args: ["check", "--json"] });
  addAssertion(ctx, `${input.label}_second_check_exit0`, check2.exitCode === 0 && check2.stderr === "");
  const view2 = parseCheckFromCli(check2);
  compareCheckWithExpected(ctx, `${input.label}_second_check`, view2, ctx.caseDef.expected);
  addAssertion(
    ctx,
    `${input.label}_second_check_no_duplicate`,
    readLedgerEntries(ctx.workspace).length === 1 && hashTree(ctx.workspace).sha256 === input.hashRecovered,
  );
  addAssertion(ctx, "crash_no_leftovers_final", leftoversClean(findLeftovers(ctx.workspace)));
  return view2;
}

async function caseCrashAfterRule(ctx: CaseContext): Promise<void> {
  const workspace = ctx.workspace;
  const revPid = requireRef(ctx, "rev");
  const ruleId = String(ctx.caseDef.refs?.["rule_id"] ?? "");
  const fault = ctx.caseDef.fault ?? "decision:after-rule";
  const hashStart = hashTree(workspace).sha256;
  const crash = await cliStep(ctx, {
    step: "crash_approve_after_rule",
    args: ["approve", revPid, "--by", "Ana Pérez"],
    extraEnv: crashEnv(fault),
    timeoutMs: 30000,
    fault,
  });
  assertCrashAfterRuleState(ctx, { revPid, ruleId, crash });
  const check1 = await cliStep(ctx, { step: "crash_check_recover", args: ["check", "--json"] });
  addAssertion(ctx, "crash_check_exit0", check1.exitCode === 0 && check1.stderr === "");
  const view = parseCheckFromCli(check1);
  compareCheckWithExpected(ctx, "crash_check", view, ctx.caseDef.expected);
  assertCrashAfterRuleRecovered(ctx, { revPid, ruleId });
  const hashRecovered = hashTree(workspace).sha256;
  await secondCheckUnchanged(ctx, { label: "crash", hashRecovered });
  recordCrashView(ctx, view, hashStart);
}

function assertCrashLedgerInitial(
  ctx: CaseContext,
  input: { readonly firstPid: string; readonly crash: CliResult },
): void {
  const workspace = ctx.workspace;
  addAssertion(
    ctx,
    "crash_ledger_nonzero",
    input.crash.exitCode !== 0 && !input.crash.timedOut,
    `exit=${String(input.crash.exitCode)} signal=${String(input.crash.signal)}`,
  );
  addAssertion(ctx, "crash_ledger_stdout_empty", input.crash.stdout === "");
  const afterCrash = findLeftovers(workspace);
  addAssertion(ctx, "crash_ledger_one_entry", readLedgerLinesText(workspace).length === 1);
  addAssertion(
    ctx,
    "crash_ledger_first_pending",
    proposalFrontmatter(workspace, input.firstPid)?.["status"] === "pending",
  );
  addAssertion(
    ctx,
    "crash_ledger_lock_and_journal_present",
    afterCrash.lock && afterCrash.journal,
    JSON.stringify(afterCrash),
  );
  addAssertion(ctx, "crash_ledger_first_rule_written", existsSync(join(workspace, "norma", "rules", "REG-CON-001.md")));
}

async function caseCrashAfterLedgerNextDecision(ctx: CaseContext): Promise<void> {
  const workspace = ctx.workspace;
  const firstPid = requireRef(ctx, String(ctx.caseDef.refs?.["first"] ?? "a"));
  const secondPid = requireRef(ctx, String(ctx.caseDef.refs?.["second"] ?? "b"));
  const fault = ctx.caseDef.fault ?? "decision:after-ledger";
  const hashStart = hashTree(workspace).sha256;
  const crash = await cliStep(ctx, {
    step: "crash_approve_after_ledger",
    args: ["approve", firstPid, "--by", "Ana Pérez"],
    extraEnv: crashEnv(fault),
    timeoutMs: 30000,
    fault,
  });
  assertCrashLedgerInitial(ctx, { firstPid, crash });
  const next = await cliStep(ctx, {
    step: "crash_ledger_next_approve",
    args: ["approve", secondPid, "--by", "Ana Pérez"],
  });
  addAssertion(ctx, "crash_ledger_next_ok", next.exitCode === 0 && next.stderr === "");
  const entries = readLedgerEntries(workspace);
  const seq = entries.map((entry) => entry["seq"]);
  addAssertion(ctx, "crash_ledger_seq_1_2", JSON.stringify(seq) === JSON.stringify([1, 2]), JSON.stringify(seq));
  addAssertion(
    ctx,
    "crash_ledger_proposals_order",
    entries[0]?.["proposal_id"] === firstPid && entries[1]?.["proposal_id"] === secondPid,
  );
  addAssertion(
    ctx,
    "crash_ledger_both_approved",
    proposalFrontmatter(workspace, firstPid)?.["status"] === "approved" &&
      proposalFrontmatter(workspace, secondPid)?.["status"] === "approved",
  );
  addAssertion(
    ctx,
    "crash_ledger_both_rules",
    existsSync(join(workspace, "norma", "rules", "REG-CON-001.md")) &&
      existsSync(join(workspace, "norma", "rules", "REG-CON-002.md")),
  );
  addAssertion(ctx, "crash_ledger_no_leftovers", leftoversClean(findLeftovers(workspace)));
  const checkResult = await cliStep(ctx, { step: "crash_ledger_check", args: ["check", "--json"] });
  addAssertion(ctx, "crash_ledger_check_exit", checkResult.exitCode === 0 && checkResult.stderr === "");
  const view = parseCheckFromCli(checkResult);
  compareCheckWithExpected(ctx, "crash_ledger_check", view, ctx.caseDef.expected);
  addAssertion(ctx, "crash_ledger_no_leftovers_final", leftoversClean(findLeftovers(workspace)));
  recordCrashView(ctx, view, hashStart);
}

function assertCrashRejectState(
  ctx: CaseContext,
  input: { readonly revPid: string; readonly ruleId: string; readonly crash: CliResult },
): void {
  const workspace = ctx.workspace;
  addAssertion(
    ctx,
    "crash_reject_nonzero",
    input.crash.exitCode !== 0 && !input.crash.timedOut,
    `exit=${String(input.crash.exitCode)}`,
  );
  addAssertion(ctx, "crash_reject_stdout_empty", input.crash.stdout === "");
  const entries = readLedgerEntries(workspace);
  addAssertion(
    ctx,
    "crash_reject_ledger_one",
    entries.length === 1 && entries[0]?.["action"] === "reject" && entries[0]?.["proposal_id"] === input.revPid,
  );
  addAssertion(ctx, "crash_reject_pending", proposalFrontmatter(workspace, input.revPid)?.["status"] === "pending");
  addAssertion(ctx, "crash_reject_no_rule", !existsSync(join(workspace, "norma", "rules", `${input.ruleId}.md`)));
  const afterCrash = findLeftovers(workspace);
  addAssertion(
    ctx,
    "crash_reject_lock_and_journal_present",
    afterCrash.lock && afterCrash.journal,
    JSON.stringify(afterCrash),
  );
  addAssertion(ctx, "crash_reject_journal_rule_null", journalRuleIsNull(workspace));
}

function assertCrashRejectRecovered(
  ctx: CaseContext,
  input: { readonly revPid: string; readonly ruleId: string; readonly reason: string },
): void {
  const workspace = ctx.workspace;
  const finalProposal = proposalFrontmatter(workspace, input.revPid);
  addAssertion(
    ctx,
    "crash_reject_recovered_proposal",
    finalProposal?.["status"] === "rejected" &&
      finalProposal?.["decided_by"] === "Ana Pérez" &&
      finalProposal?.["decision_note"] === input.reason,
    JSON.stringify({
      status: finalProposal?.["status"],
      decided_by: finalProposal?.["decided_by"],
      decision_note: finalProposal?.["decision_note"],
    }),
  );
  addAssertion(
    ctx,
    "crash_reject_recovered_no_rule",
    !existsSync(join(workspace, "norma", "rules", `${input.ruleId}.md`)),
  );
  const ledgerFinal = readLedgerEntries(workspace);
  addAssertion(
    ctx,
    "crash_reject_ledger_final",
    ledgerFinal.length === 1 &&
      ledgerFinal[0]?.["action"] === "reject" &&
      ledgerFinal[0]?.["proposal_id"] === input.revPid &&
      ledgerFinal[0]?.["note"] === input.reason,
  );
  addAssertion(ctx, "crash_reject_no_leftovers", leftoversClean(findLeftovers(workspace)));
}

async function caseCrashRejectAfterLedgerCheck(ctx: CaseContext): Promise<void> {
  const workspace = ctx.workspace;
  const revPid = requireRef(ctx, "rev");
  const ruleId = String(ctx.caseDef.refs?.["rule_id"] ?? "");
  const fault = ctx.caseDef.fault ?? "decision:after-ledger";
  const hashStart = hashTree(workspace).sha256;
  const reason = "Falta documentación completa";
  const crash = await cliStep(ctx, {
    step: "crash_reject_after_ledger",
    args: ["reject", revPid, "--by", "Ana Pérez", "--reason", reason],
    extraEnv: crashEnv(fault),
    timeoutMs: 30000,
    fault,
  });
  assertCrashRejectState(ctx, { revPid, ruleId, crash });
  const check1 = await cliStep(ctx, { step: "crash_reject_check_recover", args: ["check", "--json"] });
  addAssertion(ctx, "crash_reject_check_exit0", check1.exitCode === 0 && check1.stderr === "");
  const view = parseCheckFromCli(check1);
  compareCheckWithExpected(ctx, "crash_reject_check", view, ctx.caseDef.expected);
  assertCrashRejectRecovered(ctx, { revPid, ruleId, reason });
  const hashRecovered = hashTree(workspace).sha256;
  const check2 = await cliStep(ctx, { step: "crash_reject_check_second", args: ["check", "--json"] });
  addAssertion(
    ctx,
    "crash_reject_second_check_ok",
    check2.exitCode === 0 &&
      check2.stderr === "" &&
      hashTree(workspace).sha256 === hashRecovered &&
      readLedgerEntries(workspace).length === 1,
  );
  recordCrashView(ctx, view, hashStart);
}

export async function executeCrashCase(ctx: CaseContext): Promise<void> {
  if (ctx.caseDef.kind === "crash_after_rule_check") {
    await caseCrashAfterRule(ctx);
  } else if (ctx.caseDef.kind === "crash_after_ledger_next_decision") {
    await caseCrashAfterLedgerNextDecision(ctx);
  } else {
    await caseCrashRejectAfterLedgerCheck(ctx);
  }
}
