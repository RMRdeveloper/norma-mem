import { checkRuleApprovals } from "#core/check-approvals.ts";
import { checkProposalDecisions } from "#core/check-decisions.ts";
import { scanLedgerLines, type LedgerScanResult } from "#core/check-ledger.ts";
import { checkPendingProposals } from "#core/check-pending.ts";
import { scanProposalFiles, type ProposalScanResult } from "#core/check-proposals.ts";
import { checkRelationsAgainstRules } from "#core/check-relations.ts";
import {
  makeIssue,
  type CheckFileInput,
  type CheckIssue,
  type CheckReport,
  type CheckStats,
} from "#core/check-report.ts";
import { scanRuleFiles, type RuleScanResult } from "#core/check-rules.ts";
import { loadConfig } from "#core/config.ts";
import { recoverPendingDecision } from "#core/decision-journal.ts";
import { CONFIG_RELATIVE_PATH, PROPOSALS_RELATIVE_DIR, RULES_RELATIVE_DIR } from "#core/layout.ts";
import { listProposalFiles, listRuleFiles, readLedgerLines, type StoredFile } from "#core/store.ts";
import { ERROR_PARAM_KEYS, ISSUE_CODES, type WorkspacePaths } from "#core/types.ts";

export type { CheckIssue, CheckReport, CheckStats } from "#core/check-report.ts";

interface CheckCollectionInput {
  readonly ruleFileCount: number;
  readonly proposalFileCount: number;
  readonly ruleFileNames: ReadonlySet<string>;
  readonly ruleScan: RuleScanResult;
  readonly proposalScan: ProposalScanResult;
  readonly ledgerScan: LedgerScanResult;
}

interface CrossCheckInput {
  readonly ruleFileNames: ReadonlySet<string>;
  readonly ruleScan: RuleScanResult;
  readonly proposalScan: ProposalScanResult;
  readonly ledgerScan: LedgerScanResult;
}

function toCheckFile(file: StoredFile, relativeDirectory: string): CheckFileInput {
  return {
    name: file.name,
    relativePath: `${relativeDirectory}/${file.name}`,
    content: file.content,
  };
}

function configIssues(paths: WorkspacePaths): readonly CheckIssue[] {
  const config = loadConfig(paths);
  if (config.ok) {
    return [];
  }
  return [makeIssue({ code: ISSUE_CODES.invalidConfig, params: config.error.params, file: CONFIG_RELATIVE_PATH })];
}

function ruleRelationIssues(ruleScan: RuleScanResult): readonly CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const scanned of ruleScan.entries) {
    issues.push(
      ...checkRelationsAgainstRules({
        relations: scanned.rule.relations,
        sourceId: scanned.rule.id,
        file: scanned.file,
        rulesById: ruleScan.rulesById,
      }),
    );
  }
  return issues;
}

function crossCheckIssues({
  ruleFileNames,
  ruleScan,
  proposalScan,
  ledgerScan,
}: CrossCheckInput): readonly CheckIssue[] {
  return [
    ...checkRuleApprovals({
      rules: ruleScan.entries,
      existingFileNames: ruleFileNames,
      ledgerEntries: ledgerScan.entries,
    }),
    ...checkProposalDecisions({
      proposals: proposalScan.entries,
      ledgerEntries: ledgerScan.entries,
    }),
    ...checkPendingProposals({
      proposals: proposalScan.entries,
      rulesById: ruleScan.rulesById,
      ruleFileNames,
    }),
  ];
}

function collectIssues(paths: WorkspacePaths, collection: CheckCollectionInput): readonly CheckIssue[] {
  const { ruleScan, proposalScan, ledgerScan, ruleFileNames } = collection;
  return [
    ...configIssues(paths),
    ...ruleScan.issues,
    ...ruleRelationIssues(ruleScan),
    ...proposalScan.issues,
    ...ledgerScan.issues,
    ...crossCheckIssues({ ruleFileNames, ruleScan, proposalScan, ledgerScan }),
  ];
}

function buildStats({
  ruleFileCount,
  proposalFileCount,
  ruleScan,
  proposalScan,
  ledgerScan,
}: CheckCollectionInput): CheckStats {
  return {
    rules: ruleFileCount,
    active: ruleScan.entries.filter((entry) => entry.rule.status === "active").length,
    deprecated: ruleScan.entries.filter((entry) => entry.rule.status === "deprecated").length,
    proposals: proposalFileCount,
    pending: proposalScan.entries.filter((entry) => entry.proposal.status === "pending").length,
    ledger_entries: ledgerScan.entries.length,
  };
}

function recoveryIssues(paths: WorkspacePaths): readonly CheckIssue[] {
  const recovery = recoverPendingDecision(paths);
  if (recovery.ok) {
    return [];
  }
  return [
    makeIssue({
      code: ISSUE_CODES.pendingDecision,
      params: { [ERROR_PARAM_KEYS.reason]: recovery.error.code },
    }),
  ];
}

export function runCheck(paths: WorkspacePaths): CheckReport {
  const pendingRecoveryIssues = recoveryIssues(paths);
  const ruleFiles = listRuleFiles(paths);
  const proposalFiles = listProposalFiles(paths);
  const ruleScan = scanRuleFiles(ruleFiles.map((file) => toCheckFile(file, RULES_RELATIVE_DIR)));
  const proposalScan = scanProposalFiles(proposalFiles.map((file) => toCheckFile(file, PROPOSALS_RELATIVE_DIR)));
  const ledgerScan = scanLedgerLines(readLedgerLines(paths));
  const collection: CheckCollectionInput = {
    ruleFileCount: ruleFiles.length,
    proposalFileCount: proposalFiles.length,
    ruleFileNames: new Set(ruleFiles.map((file) => file.name)),
    ruleScan,
    proposalScan,
    ledgerScan,
  };
  const issues = [...pendingRecoveryIssues, ...collectIssues(paths, collection)];
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  return { ok: errors.length === 0, errors, warnings, stats: buildStats(collection) };
}
