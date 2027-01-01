import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";

import type { CliResult } from "./binary.ts";
import { hashTree } from "./files.ts";
import { addAssertion, findLeftovers, leftoversClean, parseCheckFromCli, roundMs } from "./integrity-common.ts";
import {
  checkFailedDecision,
  cliStep,
  compareCheckWithExpected,
  harnessRecord,
  requireRef,
} from "./integrity-context.ts";
import type { CaseContext } from "./integrity-types.ts";

interface LockState {
  readonly lockPath: string;
  readonly lockContent: string;
  readonly lockMtime: number;
  readonly hashStart: string;
  readonly hashLocked: string;
}

function createLock(ctx: CaseContext): LockState {
  const workspace = ctx.workspace;
  const hashStart = hashTree(workspace).sha256;
  const lockPath = join(workspace, "norma", ".decision.lock");
  const lockContent = JSON.stringify({ pid: process.pid, token: randomBytes(16).toString("hex") });
  const lockCreatedAt = performance.now();
  writeFileSync(lockPath, lockContent, "utf8");
  const lockMtime = statSync(lockPath).mtimeMs;
  ctx.commands.push(harnessRecord("harness_create_lock", performance.now() - lockCreatedAt));
  const hashLocked = hashTree(workspace).sha256;
  addAssertion(ctx, "lock_file_created", existsSync(lockPath) && readFileSync(lockPath, "utf8") === lockContent);
  return { lockPath, lockContent, lockMtime, hashStart, hashLocked };
}

function assertLockOutcome(
  ctx: CaseContext,
  input: {
    readonly lock: LockState;
    readonly approveResult: CliResult;
    readonly rejectResult: CliResult;
    readonly codes: readonly string[];
  },
): void {
  const approveCode = input.codes[0] ?? "bloqueo_ocupado";
  const rejectCode = input.codes[1] ?? "bloqueo_ocupado";
  addAssertion(
    ctx,
    "lock_approve_fails",
    checkFailedDecision(ctx, {
      label: "lock_approve_fails_code",
      result: input.approveResult,
      expectedCode: approveCode,
    }),
  );
  addAssertion(
    ctx,
    "lock_reject_fails",
    checkFailedDecision(ctx, { label: "lock_reject_fails_code", result: input.rejectResult, expectedCode: rejectCode }),
  );
  addAssertion(
    ctx,
    "lock_timeout_wait_approve",
    input.approveResult.durationMs >= 9000,
    String(roundMs(input.approveResult.durationMs)),
  );
  addAssertion(
    ctx,
    "lock_timeout_wait_reject",
    input.rejectResult.durationMs >= 9000,
    String(roundMs(input.rejectResult.durationMs)),
  );
  const lockAfter = existsSync(input.lock.lockPath) ? readFileSync(input.lock.lockPath, "utf8") : null;
  const lockMtimeAfter = existsSync(input.lock.lockPath) ? statSync(input.lock.lockPath).mtimeMs : -1;
  addAssertion(ctx, "lock_content_unchanged", lockAfter === input.lock.lockContent);
  addAssertion(
    ctx,
    "lock_mtime_unchanged",
    lockMtimeAfter === input.lock.lockMtime,
    `${input.lock.lockMtime} -> ${lockMtimeAfter}`,
  );
  addAssertion(ctx, "workspace_unchanged_while_locked", hashTree(ctx.workspace).sha256 === input.lock.hashLocked);
}

export async function caseLockBusy(ctx: CaseContext, codes: readonly string[]): Promise<void> {
  const workspace = ctx.workspace;
  const revPid = requireRef(ctx, "rev");
  const lock = createLock(ctx);
  const [approveResult, rejectResult] = await Promise.all([
    cliStep(ctx, { step: "lock_approve", args: ["approve", revPid, "--by", "Ana Pérez"], timeoutMs: 30000 }),
    cliStep(ctx, {
      step: "lock_reject",
      args: ["reject", revPid, "--by", "Ana Pérez", "--reason", "Prueba de bloqueo ocupado"],
      timeoutMs: 30000,
    }),
  ]);
  assertLockOutcome(ctx, { lock, approveResult, rejectResult, codes });
  unlinkSync(lock.lockPath);
  ctx.commands.push(harnessRecord("harness_remove_lock", 0));
  const approveAfter = await cliStep(ctx, {
    step: "lock_approve_after_release",
    args: ["approve", revPid, "--by", "Ana Pérez"],
  });
  addAssertion(ctx, "approve_after_release_ok", approveAfter.exitCode === 0 && approveAfter.stderr === "");
  const checkResult = await cliStep(ctx, { step: "lock_check", args: ["check", "--json"] });
  addAssertion(ctx, "lock_check_exit", checkResult.exitCode === 0 && checkResult.stderr === "");
  const view = parseCheckFromCli(checkResult);
  compareCheckWithExpected(ctx, "lock_check", view, ctx.caseDef.expected);
  addAssertion(ctx, "lock_no_leftovers", leftoversClean(findLeftovers(workspace)));
  ctx.extra["actual_errors"] = [];
  ctx.extra["actual_errors_mcp"] = [];
  ctx.extra["actual_warnings"] = [];
  ctx.extra["actual_stats"] = view?.stats ?? null;
  ctx.extra["primary_before"] = lock.hashStart;
  ctx.extra["primary_after"] = hashTree(workspace).sha256;
  ctx.extra["lock"] = {
    pid: process.pid,
    token_redacted: true,
    duration_ms: Math.round(approveResult.durationMs),
    reject_duration_ms: Math.round(rejectResult.durationMs),
  };
}
