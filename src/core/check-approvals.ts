import type { LedgerEntryAtLine } from "#core/check-ledger.ts";
import { makeIssue, type CheckIssue } from "#core/check-report.ts";
import type { ScannedRule } from "#core/check-rules.ts";
import { ruleFileName } from "#core/ids.ts";
import { LEDGER_RELATIVE_PATH } from "#core/layout.ts";
import type { LedgerEntry } from "#core/ledger.ts";
import { ISSUE_CODES, type RuleId } from "#core/types.ts";

export interface RuleApprovalCheckInput {
  readonly rules: readonly ScannedRule[];
  readonly existingFileNames: ReadonlySet<string>;
  readonly ledgerEntries: readonly LedgerEntryAtLine[];
}

interface ApprovalRecord {
  readonly entry: LedgerEntry;
  readonly line: number;
}

interface MissingApprovedRulesInput {
  readonly knownIds: ReadonlySet<RuleId>;
  readonly existingFileNames: ReadonlySet<string>;
  readonly ledgerEntries: readonly LedgerEntryAtLine[];
}

function lastApprovalsByRule(ledgerEntries: readonly LedgerEntryAtLine[]): ReadonlyMap<RuleId, ApprovalRecord> {
  const approvals = new Map<RuleId, ApprovalRecord>();
  for (const { entry, line } of ledgerEntries) {
    if (entry.action === "approve") {
      approvals.set(entry.rule_id, { entry, line });
    }
  }
  return approvals;
}

function checkMissingApprovedRules({
  knownIds,
  existingFileNames,
  ledgerEntries,
}: MissingApprovedRulesInput): readonly CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const { entry, line } of ledgerEntries) {
    if (entry.action !== "approve") {
      continue;
    }
    const exists = knownIds.has(entry.rule_id) || existingFileNames.has(ruleFileName(entry.rule_id));
    if (!exists) {
      issues.push(
        makeIssue({
          code: ISSUE_CODES.missingRule,
          params: { id: entry.rule_id, seq: entry.seq, line },
          file: LEDGER_RELATIVE_PATH,
          line,
        }),
      );
    }
  }
  return issues;
}

function checkRuleDerivation(
  rules: readonly ScannedRule[],
  approvals: ReadonlyMap<RuleId, ApprovalRecord>,
): readonly CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const scanned of rules) {
    const approval = approvals.get(scanned.rule.id);
    if (approval === undefined) {
      issues.push(
        makeIssue({ code: ISSUE_CODES.ruleWithoutApproval, params: { id: scanned.rule.id }, file: scanned.file }),
      );
      continue;
    }
    const expected = approval.entry.rule_sha256 ?? "";
    if (expected !== scanned.sha256) {
      issues.push(
        makeIssue({
          code: ISSUE_CODES.alteredRule,
          params: { id: scanned.rule.id, expected, actual: scanned.sha256 },
          file: scanned.file,
        }),
      );
    }
  }
  return issues;
}

export function checkRuleApprovals({
  rules,
  existingFileNames,
  ledgerEntries,
}: RuleApprovalCheckInput): readonly CheckIssue[] {
  const knownIds = new Set(rules.map((scanned) => scanned.rule.id));
  const approvals = lastApprovalsByRule(ledgerEntries);
  return [
    ...checkMissingApprovedRules({ knownIds, existingFileNames, ledgerEntries }),
    ...checkRuleDerivation(rules, approvals),
  ];
}
