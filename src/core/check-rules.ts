import { makeIssue, makeParseIssue, type CheckFileInput, type CheckIssue } from "#core/check-report.ts";
import { ruleFileName } from "#core/ids.ts";
import { sha256Hex } from "#core/ledger.ts";
import { parseRule } from "#core/rule-document.ts";
import { ISSUE_CODES, type Rule, type RuleId } from "#core/types.ts";

export interface ScannedRule {
  readonly rule: Rule;
  readonly file: string;
  readonly sha256: string;
}

export interface RuleScanResult {
  readonly entries: readonly ScannedRule[];
  readonly issues: readonly CheckIssue[];
  readonly rulesById: ReadonlyMap<RuleId, Rule>;
}

interface RuleScanState {
  readonly entries: ScannedRule[];
  readonly issues: CheckIssue[];
  readonly rulesById: Map<RuleId, Rule>;
  readonly firstFileById: Map<RuleId, string>;
}

interface RuleReportInput {
  readonly file: CheckFileInput;
  readonly rule: Rule;
  readonly state: RuleScanState;
}

function reportRuleIdentity({ file, rule, state }: RuleReportInput): void {
  const expected = ruleFileName(rule.id);
  if (file.name !== expected) {
    state.issues.push(
      makeIssue({
        code: ISSUE_CODES.fileNameMismatch,
        params: { id: rule.id, expected, actual: file.name },
        file: file.relativePath,
      }),
    );
  }
  const firstFile = state.firstFileById.get(rule.id);
  if (firstFile === undefined) {
    state.firstFileById.set(rule.id, file.relativePath);
  } else {
    state.issues.push(
      makeIssue({
        code: ISSUE_CODES.duplicateId,
        params: { id: rule.id, first_file: firstFile },
        file: file.relativePath,
      }),
    );
  }
}

function reportUnknownRuleFields({ file, rule, state }: RuleReportInput): void {
  for (const field of Object.keys(rule.extra)) {
    state.issues.push(
      makeIssue({ code: ISSUE_CODES.unknownRuleField, params: { id: rule.id, field }, file: file.relativePath }),
    );
  }
}

function scanRuleFile(file: CheckFileInput, state: RuleScanState): void {
  const parsed = parseRule(file.content);
  if (!parsed.ok) {
    state.issues.push(
      makeParseIssue({ error: parsed.error, fallbackCode: ISSUE_CODES.invalidRule, file: file.relativePath }),
    );
    return;
  }
  const rule = parsed.value;
  reportRuleIdentity({ file, rule, state });
  reportUnknownRuleFields({ file, rule, state });
  state.entries.push({ rule, file: file.relativePath, sha256: sha256Hex(file.content) });
  if (!state.rulesById.has(rule.id)) {
    state.rulesById.set(rule.id, rule);
  }
}

export function scanRuleFiles(files: readonly CheckFileInput[]): RuleScanResult {
  const state: RuleScanState = {
    entries: [],
    issues: [],
    rulesById: new Map(),
    firstFileById: new Map(),
  };
  for (const file of files) {
    scanRuleFile(file, state);
  }
  return { entries: state.entries, issues: state.issues, rulesById: state.rulesById };
}
