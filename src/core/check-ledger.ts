import { makeIssue, type CheckIssue } from "#core/check-report.ts";
import { LEDGER_RELATIVE_PATH } from "#core/layout.ts";
import { parseLedgerEntry, verifyLedgerLines, type LedgerEntry } from "#core/ledger.ts";

export interface LedgerEntryAtLine {
  readonly entry: LedgerEntry;
  readonly line: number;
}

export interface LedgerScanResult {
  readonly issues: readonly CheckIssue[];
  readonly entries: readonly LedgerEntryAtLine[];
}

export function scanLedgerLines(lines: readonly string[]): LedgerScanResult {
  const verification = verifyLedgerLines(lines);
  const issues = verification.issues.map((issue) =>
    makeIssue({ code: issue.code, params: issue.params, file: LEDGER_RELATIVE_PATH, line: issue.line }),
  );
  const entries: LedgerEntryAtLine[] = [];
  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") {
      continue;
    }
    const parsed = parseLedgerEntry(line);
    if (parsed.ok) {
      entries.push({ entry: parsed.value, line: index + 1 });
    }
  }
  return { issues, entries };
}
