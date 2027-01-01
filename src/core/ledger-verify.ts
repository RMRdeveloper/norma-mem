import {
  GENESIS_PREV_HASH,
  LEDGER_PARAM_KEYS,
  computeLedgerHash,
  type LedgerEntry,
  type LedgerIssue,
  type LedgerIssueDraft,
  type LedgerVerification,
  type VerifiedLedger,
} from "#core/ledger-format.ts";
import { parseLedgerLine } from "#core/ledger-validate.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, ISSUE_CODES, type IssueCode } from "#core/types.ts";

interface LedgerScanContext {
  readonly entries: LedgerEntry[];
  readonly issues: LedgerIssue[];
  expectedSeq: number;
  expectedPrevHash: string;
  resyncPending: boolean;
}

function toLedgerIssue(draft: LedgerIssueDraft, line: number): LedgerIssue {
  return { code: draft.code, line, params: { [LEDGER_PARAM_KEYS.line]: line, ...draft.params } };
}

function entryIssue(
  code: IssueCode,
  line: number,
  seq: number,
  expected: number | string,
  actual: number | string,
): LedgerIssue {
  return toLedgerIssue(
    {
      code,
      params: {
        [LEDGER_PARAM_KEYS.seq]: seq,
        [LEDGER_PARAM_KEYS.expected]: expected,
        [LEDGER_PARAM_KEYS.actual]: actual,
      },
    },
    line,
  );
}

interface ContinuityCheckInput {
  readonly context: LedgerScanContext;
  readonly entry: LedgerEntry;
  readonly lineNumber: number;
}

function reportContinuityIssues({ context, entry, lineNumber }: ContinuityCheckInput): void {
  if (context.resyncPending) {
    return;
  }
  if (entry.seq !== context.expectedSeq) {
    context.issues.push(entryIssue(ISSUE_CODES.ledgerSequence, lineNumber, entry.seq, context.expectedSeq, entry.seq));
  }
  if (entry.prev_hash !== context.expectedPrevHash) {
    context.issues.push(
      entryIssue(ISSUE_CODES.ledgerChain, lineNumber, entry.seq, context.expectedPrevHash, entry.prev_hash),
    );
  }
}

function entryHashIssue(entry: LedgerEntry, lineNumber: number): LedgerIssue | undefined {
  const expectedHash = computeLedgerHash(entry);
  if (entry.hash === expectedHash) {
    return undefined;
  }
  return entryIssue(ISSUE_CODES.ledgerHash, lineNumber, entry.seq, expectedHash, entry.hash);
}

function recordVerifiedEntry(context: LedgerScanContext, entry: LedgerEntry): void {
  context.entries.push(entry);
  context.expectedSeq = entry.seq + 1;
  context.expectedPrevHash = entry.hash;
  context.resyncPending = false;
}

function scanLedgerLine(context: LedgerScanContext, rawLine: string, lineNumber: number): void {
  if (rawLine.trim() === "") {
    return;
  }
  const parsed = parseLedgerLine(rawLine);
  if (!parsed.ok) {
    context.issues.push(...parsed.issues.map((issue) => toLedgerIssue(issue, lineNumber)));
    context.resyncPending = true;
    return;
  }
  const entry = parsed.entry;
  reportContinuityIssues({ context, entry, lineNumber });
  const hashIssue = entryHashIssue(entry, lineNumber);
  if (hashIssue !== undefined) {
    context.issues.push(hashIssue);
  }
  recordVerifiedEntry(context, entry);
}

export function verifyLedgerLines(lines: readonly string[]): LedgerVerification {
  const context: LedgerScanContext = {
    entries: [],
    issues: [],
    expectedSeq: 1,
    expectedPrevHash: GENESIS_PREV_HASH,
    resyncPending: false,
  };
  for (const [index, line] of lines.entries()) {
    scanLedgerLine(context, line, index + 1);
  }
  return {
    ok: context.issues.length === 0,
    entries: context.entries,
    issues: context.issues,
    nextSeq: context.expectedSeq,
    lastHash: context.expectedPrevHash,
  };
}

export function verifyLedger(lines: readonly string[]): Result<VerifiedLedger> {
  const verification = verifyLedgerLines(lines);
  const firstIssue = verification.issues[0];
  if (firstIssue !== undefined) {
    return err(
      new NormaError(ERROR_CODES.invalidLedger, {
        [ERROR_PARAM_KEYS.detail]: `${firstIssue.code} (line ${firstIssue.line})`,
      }),
    );
  }
  return ok({
    entries: verification.entries,
    nextSeq: verification.nextSeq,
    lastHash: verification.lastHash,
  });
}
