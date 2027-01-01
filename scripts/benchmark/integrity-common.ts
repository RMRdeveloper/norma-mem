import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import type { CliResult } from "./binary.ts";
import { environmentError } from "./errors.ts";
import type { CaseAssertion, CaseContext, CheckView, Leftovers } from "./integrity-types.ts";
import type { IntegrityIssueExpectation, IntegrityMutation } from "./types.ts";

const STAT_KEYS = ["rules", "active", "deprecated", "proposals", "pending", "ledger_entries"] as const;

export function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

export function addAssertion(ctx: CaseContext, name: string, pass: boolean, detail?: string): boolean {
  const assertion: CaseAssertion = detail === undefined ? { name, pass } : { name, pass, detail };
  ctx.assertions.push(assertion);
  return pass;
}

export function extractErrorCode(text: string): string | null {
  const match = /^Error \[([^\]]+)\]:/u.exec(text.trimStart());
  return match?.[1] ?? null;
}

function normalizeIssue(issue: unknown): IntegrityIssueExpectation | null {
  if (typeof issue !== "object" || issue === null) {
    return null;
  }
  const record = issue as Record<string, unknown>;
  if (typeof record["code"] !== "string") {
    return null;
  }
  return typeof record["file"] === "string" ? { code: record["code"], file: record["file"] } : { code: record["code"] };
}

export function normalizeIssues(value: unknown): readonly IntegrityIssueExpectation[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const issues: IntegrityIssueExpectation[] = [];
  for (const item of value) {
    const normalized = normalizeIssue(item);
    if (normalized !== null) {
      issues.push(normalized);
    }
  }
  return issues;
}

function issueKey(issue: IntegrityIssueExpectation): string {
  return `${issue.code}\u0000${issue.file ?? ""}`;
}

export function sortedIssueKeys(issues: readonly IntegrityIssueExpectation[]): readonly string[] {
  return issues.map((issue) => issueKey(issue)).toSorted();
}

export function sameIssues(
  left: readonly IntegrityIssueExpectation[],
  right: readonly IntegrityIssueExpectation[],
): boolean {
  const a = sortedIssueKeys(left);
  const b = sortedIssueKeys(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function normalizeStats(value: unknown): Readonly<Record<string, number>> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const stats: Record<string, number> = {};
  for (const key of STAT_KEYS) {
    const item = record[key];
    if (typeof item !== "number") {
      return null;
    }
    stats[key] = item;
  }
  return stats;
}

export function sameStats(
  actual: Readonly<Record<string, number>> | null,
  expected: Readonly<Record<string, number>>,
): boolean {
  if (actual === null) {
    return false;
  }
  return Object.entries(expected).every(([key, value]) => actual[key] === value);
}

export function parseCheckFromJson(value: unknown): CheckView | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (typeof record["ok"] !== "boolean" || !Array.isArray(record["errors"]) || !Array.isArray(record["warnings"])) {
    return null;
  }
  const stats = normalizeStats(record["stats"]);
  if (stats === null) {
    return null;
  }
  return {
    ok: record["ok"],
    errors: normalizeIssues(record["errors"]),
    warnings: normalizeIssues(record["warnings"]),
    stats,
  };
}

export function parseCheckFromCli(result: CliResult): CheckView | null {
  if (result.exitCode !== 0 && result.exitCode !== 1) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.stdout) as unknown;
  } catch (error) {
    throw environmentError("integrity_invalid_check_json", "norma check --json returned invalid JSON", null, error);
  }
  return parseCheckFromJson(parsed);
}

export function findLeftovers(workspace: string): Leftovers {
  const temporaryArtifacts: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.includes(".tmp")) {
        temporaryArtifacts.push(relative(workspace, full).replaceAll("\\", "/"));
      }
    }
  };
  walk(workspace);
  return {
    lock: existsSync(join(workspace, "norma", ".decision.lock")),
    journal: existsSync(join(workspace, "norma", ".decision-pending.json")),
    tmp: temporaryArtifacts.toSorted(),
  };
}

export function leftoversClean(leftovers: Leftovers): boolean {
  return !leftovers.lock && !leftovers.journal && leftovers.tmp.length === 0;
}

export function leftoversAsExpected(leftovers: Leftovers, journalExpected: boolean): boolean {
  if (journalExpected) {
    return !leftovers.lock && leftovers.journal && leftovers.tmp.length === 0;
  }
  return leftoversClean(leftovers);
}

export function safeWorkspacePath(workspace: string, relativePath: string): string {
  const full = resolve(workspace, relativePath);
  const root = resolve(workspace);
  if (full !== root && !full.startsWith(`${root}${sep}`)) {
    throw environmentError("integrity_invalid_mutation_path", `Mutation path escapes workspace: ${relativePath}`);
  }
  return full;
}

export function readLedgerLinesText(workspace: string): readonly string[] {
  const path = join(workspace, "norma", "ledger.jsonl");
  if (!existsSync(path)) {
    return [];
  }
  const text = readFileSync(path, "utf8");
  if (text === "") {
    return [];
  }
  return text.replace(/\r?\n$/u, "").split(/\r?\n/u);
}

export function readLedgerEntries(workspace: string): readonly Record<string, unknown>[] {
  const entries: Record<string, unknown>[] = [];
  for (const [index, line] of readLedgerLinesText(workspace).entries()) {
    if (line.trim() === "") {
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch (error) {
      throw environmentError("integrity_ledger_corrupt", `Invalid JSON in ledger line ${index + 1}`, null, error);
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw environmentError("integrity_ledger_corrupt", `Ledger line ${index + 1} is not a JSON object`);
    }
    entries.push(parsed as Record<string, unknown>);
  }
  return entries;
}

function applyWriteFile(workspace: string, mutation: Extract<IntegrityMutation, { op: "write_file" }>): void {
  const path = safeWorkspacePath(workspace, mutation.path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, mutation.content, "utf8");
}

function applyDeleteFile(workspace: string, mutation: Extract<IntegrityMutation, { op: "delete_file" }>): void {
  const path = safeWorkspacePath(workspace, mutation.path);
  if (existsSync(path)) {
    rmSync(path, { force: true });
  }
}

function appendRuleText(workspace: string, ruleId: string, text: string): void {
  const path = join(workspace, "norma", "rules", `${ruleId}.md`);
  const current = readFileSync(path, "utf8");
  const separator = current.endsWith("\n") ? "\n" : "\n\n";
  writeFileSync(path, `${current}${separator}${text}\n`, "utf8");
}

function editLedgerField(workspace: string, mutation: Extract<IntegrityMutation, { op: "edit_ledger_field" }>): void {
  const path = join(workspace, "norma", "ledger.jsonl");
  const lines = [...readLedgerLinesText(workspace)];
  const index = mutation.line - 1;
  const line = lines[index];
  if (line === undefined) {
    throw environmentError("integrity_ledger_line_missing", "edit_ledger_field line is out of range");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(line) as unknown;
  } catch (error) {
    throw environmentError("integrity_ledger_corrupt", `Invalid JSON in ledger line ${mutation.line}`, null, error);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw environmentError("integrity_ledger_corrupt", `Ledger line ${mutation.line} is not a JSON object`);
  }
  const record = parsed as Record<string, unknown>;
  record[mutation.field] = mutation.value;
  lines[index] = JSON.stringify(record);
  writeFileSync(path, `${lines.join("\n")}\n`, "utf8");
}

function mutateLedger(workspace: string, mutation: IntegrityMutation): void {
  if (mutation.op === "append_rule_text") {
    appendRuleText(workspace, mutation.rule_id, mutation.text);
    return;
  }
  if (mutation.op === "delete_first_ledger_line") {
    const path = join(workspace, "norma", "ledger.jsonl");
    const lines = readLedgerLinesText(workspace);
    writeFileSync(path, lines.length > 1 ? `${lines.slice(1).join("\n")}\n` : "", "utf8");
    return;
  }
  if (mutation.op === "swap_ledger_lines") {
    const path = join(workspace, "norma", "ledger.jsonl");
    const lines = readLedgerLinesText(workspace);
    if (lines.length < 2) {
      throw environmentError("integrity_ledger_too_short", "swap_ledger_lines requires two ledger lines");
    }
    writeFileSync(path, `${lines[1] ?? ""}\n${lines[0] ?? ""}\n`, "utf8");
    return;
  }
  if (mutation.op === "edit_ledger_field") {
    editLedgerField(workspace, mutation);
    return;
  }
  throw environmentError(
    "integrity_unknown_mutation",
    `Unsupported mutation: ${String((mutation as { op?: unknown }).op)}`,
  );
}

export function applyMutations(workspace: string, mutations: readonly IntegrityMutation[]): void {
  for (const mutation of mutations) {
    if (mutation.op === "write_file") {
      applyWriteFile(workspace, mutation);
    } else if (mutation.op === "delete_file") {
      applyDeleteFile(workspace, mutation);
    } else {
      mutateLedger(workspace, mutation);
    }
  }
}
