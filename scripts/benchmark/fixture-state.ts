import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { CliResult } from "./binary.ts";
import { environmentError } from "./errors.ts";
import type { FixtureExpected, FixtureResolvedState } from "./types.ts";

export interface ProposalSummary {
  readonly id: string;
  readonly status: string;
}

export interface LedgerSummary {
  readonly entries: number;
  readonly seq: readonly number[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseJsonOutput(result: CliResult, label: string): unknown {
  try {
    return JSON.parse(result.stdout) as unknown;
  } catch (error) {
    throw environmentError("fixture_json_parse_failed", `${label} did not return valid JSON`, null, error);
  }
}

export function listActualRules(listJson: unknown): readonly string[] {
  if (!isRecord(listJson) || !Array.isArray(listJson["rules"])) {
    throw environmentError("fixture_state_unreadable", "norma list --json did not include a rules array");
  }
  const rules: string[] = [];
  for (const item of listJson["rules"]) {
    if (
      !isRecord(item) ||
      typeof item["id"] !== "string" ||
      typeof item["version"] !== "number" ||
      typeof item["status"] !== "string"
    ) {
      throw environmentError("fixture_state_unreadable", "norma list --json returned an invalid rule entry");
    }
    rules.push(`${item["id"]}@${String(item["version"])}:${item["status"]}`);
  }
  return rules.toSorted();
}

export function listProposals(reviewJson: unknown): readonly ProposalSummary[] {
  const items = isRecord(reviewJson) && Array.isArray(reviewJson["proposals"]) ? reviewJson["proposals"] : reviewJson;
  if (!Array.isArray(items)) {
    throw environmentError("fixture_state_unreadable", "norma review --json did not return a proposals list");
  }
  const summaries: ProposalSummary[] = [];
  for (const item of items) {
    if (!isRecord(item)) {
      throw environmentError("fixture_state_unreadable", "norma review --json returned an invalid proposal entry");
    }
    const id = typeof item["id"] === "string" ? item["id"] : item["proposal_id"];
    const status = item["status"];
    if (typeof id !== "string" || typeof status !== "string") {
      throw environmentError("fixture_state_unreadable", "norma review --json entry lacks id or status");
    }
    summaries.push({ id, status });
  }
  return summaries;
}

export function readLedger(workspace: string): LedgerSummary {
  const ledgerPath = join(workspace, "norma", "ledger.jsonl");
  if (!existsSync(ledgerPath)) {
    return { entries: 0, seq: [] };
  }
  const raw = readFileSync(ledgerPath, "utf8");
  if (raw === "") {
    return { entries: 0, seq: [] };
  }
  const lines = raw.replace(/\r?\n$/u, "").split(/\r?\n/u);
  const seq: number[] = [];
  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") {
      throw environmentError("fixture_ledger_corrupt", `Empty ledger line at ${index + 1} in fixture workspace`);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch (error) {
      throw environmentError("fixture_ledger_corrupt", `Invalid JSON in ledger line ${index + 1}`, null, error);
    }
    if (!isRecord(parsed) || typeof parsed["seq"] !== "number") {
      throw environmentError("fixture_ledger_corrupt", `Ledger line ${index + 1} lacks a numeric seq`);
    }
    seq.push(parsed["seq"]);
  }
  return { entries: lines.length, seq };
}

export function checkErrorCodes(checkJson: unknown): readonly string[] {
  if (!isRecord(checkJson) || !Array.isArray(checkJson["errors"])) {
    throw environmentError("fixture_state_unreadable", "norma check --json did not include errors");
  }
  const codes: string[] = [];
  for (const issue of checkJson["errors"]) {
    if (!isRecord(issue) || typeof issue["code"] !== "string") {
      throw environmentError("fixture_state_unreadable", "norma check --json returned an invalid error entry");
    }
    codes.push(issue["code"]);
  }
  return codes.toSorted();
}

function arraysEqual(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function arraysEqualNumbers(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function compareState(expected: FixtureExpected, actual: FixtureResolvedState): readonly string[] {
  const mismatches: string[] = [];
  if (!arraysEqual([...expected.rules].toSorted(), [...actual.rules].toSorted())) {
    mismatches.push("rules");
  }
  if (!arraysEqual([...expected.pending_refs].toSorted(), [...actual.pending_refs].toSorted())) {
    mismatches.push("pending_refs");
  }
  if (expected.proposals_total !== actual.proposals_total) {
    mismatches.push("proposals_total");
  }
  if (expected.ledger_entries !== actual.ledger_entries) {
    mismatches.push("ledger_entries");
  }
  if (expected.ledger_seq !== undefined && !arraysEqualNumbers(expected.ledger_seq, actual.ledger_seq)) {
    mismatches.push("ledger_seq");
  }
  if (expected.check_ok !== null && expected.check_ok !== actual.check_ok) {
    mismatches.push("check_ok");
  }
  if (
    expected.check_errors !== undefined &&
    !arraysEqual([...expected.check_errors].toSorted(), [...actual.check_errors].toSorted())
  ) {
    mismatches.push("check_errors");
  }
  return mismatches;
}
