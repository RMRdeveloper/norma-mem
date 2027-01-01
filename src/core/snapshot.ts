import { parseProposal, parseRule } from "#core/rules.ts";
import { listProposalFiles, listRuleFiles, readLedgerLines } from "#core/store.ts";
import type { Proposal, Rule, WorkspacePaths } from "#core/types.ts";

export interface WorkspaceSnapshot {
  readonly rules: readonly Rule[];
  readonly proposals: readonly Proposal[];
  readonly ledgerLines: readonly string[];
}

export function loadSnapshot(paths: WorkspacePaths): WorkspaceSnapshot {
  const rules: Rule[] = [];
  for (const file of listRuleFiles(paths)) {
    const parsed = parseRule(file.content);
    if (parsed.ok) {
      rules.push(parsed.value);
    }
  }
  const proposals: Proposal[] = [];
  for (const file of listProposalFiles(paths)) {
    const parsed = parseProposal(file.content);
    if (parsed.ok) {
      proposals.push(parsed.value);
    }
  }
  return { rules, proposals, ledgerLines: readLedgerLines(paths) };
}
