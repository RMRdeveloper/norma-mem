import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { environmentError } from "./errors.ts";
import { hashTree } from "./files.ts";
import type { CaseContext, CheckView } from "./integrity-types.ts";

export function crashEnv(fault: string): Readonly<Record<string, string>> {
  return { NORMA_TEST_FAULT: fault };
}

export function recordCrashView(ctx: CaseContext, view: CheckView | null, hashStart: string): void {
  ctx.extra["actual_errors"] = view?.errors ?? [];
  ctx.extra["actual_errors_mcp"] = [];
  ctx.extra["actual_warnings"] = view?.warnings ?? [];
  ctx.extra["actual_stats"] = view?.stats ?? null;
  ctx.extra["primary_before"] = hashStart;
  ctx.extra["primary_after"] = hashTree(ctx.workspace).sha256;
}

export function journalRuleIsNull(workspace: string): boolean {
  const journalPath = join(workspace, "norma", ".decision-pending.json");
  if (!existsSync(journalPath)) {
    return false;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(journalPath, "utf8")) as unknown;
  } catch (error) {
    throw environmentError("integrity_journal_invalid", `Invalid decision journal JSON in ${journalPath}`, null, error);
  }
  return typeof parsed === "object" && parsed !== null && (parsed as Record<string, unknown>)["rule"] === null;
}
