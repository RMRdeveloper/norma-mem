import type { ScannedProposal } from "#core/check-proposals.ts";
import { checkRelationsAgainstRules } from "#core/check-relations.ts";
import { makeIssue, type CheckIssue } from "#core/check-report.ts";
import { ruleFileName } from "#core/ids.ts";
import { CHECK_REASONS } from "#core/reasons.ts";
import { ISSUE_CODES, type Proposal, type Rule, type RuleId } from "#core/types.ts";

export interface PendingProposalCheckInput {
  readonly proposals: readonly ScannedProposal[];
  readonly rulesById: ReadonlyMap<RuleId, Rule>;
  readonly ruleFileNames: ReadonlySet<string>;
}

interface PendingRuleContext {
  readonly rulesById: ReadonlyMap<RuleId, Rule>;
  readonly ruleFileNames: ReadonlySet<string>;
}

function staleReason(proposal: Proposal, { rulesById, ruleFileNames }: PendingRuleContext): string | undefined {
  if (proposal.kind === "create") {
    const targetExists = rulesById.has(proposal.rule_id) || ruleFileNames.has(ruleFileName(proposal.rule_id));
    return targetExists ? CHECK_REASONS.ruleExists : undefined;
  }
  const target = rulesById.get(proposal.rule_id);
  if (target === undefined) {
    return CHECK_REASONS.ruleMissing;
  }
  return target.status === "active" ? undefined : CHECK_REASONS.ruleNotActive;
}

function checkPendingEntry(scanned: ScannedProposal, context: PendingRuleContext): readonly CheckIssue[] {
  const { proposal, file } = scanned;
  const issues: CheckIssue[] = [];
  const reason = staleReason(proposal, context);
  if (reason !== undefined) {
    issues.push(
      makeIssue({
        code: ISSUE_CODES.stalePendingProposal,
        params: { proposal_id: proposal.id, rule_id: proposal.rule_id, reason },
        file,
      }),
    );
  }
  if (proposal.relations !== undefined) {
    issues.push(
      ...checkRelationsAgainstRules({
        relations: proposal.relations,
        sourceId: proposal.id,
        file,
        rulesById: context.rulesById,
      }),
    );
  }
  return issues;
}

function checkDuplicateCreates(pending: readonly ScannedProposal[]): readonly CheckIssue[] {
  const groups = new Map<RuleId, ScannedProposal[]>();
  for (const scanned of pending) {
    if (scanned.proposal.kind !== "create") {
      continue;
    }
    const ruleId = scanned.proposal.rule_id;
    const group = groups.get(ruleId);
    if (group === undefined) {
      groups.set(ruleId, [scanned]);
    } else {
      group.push(scanned);
    }
  }
  const issues: CheckIssue[] = [];
  for (const [ruleId, group] of groups) {
    if (group.length < 2) {
      continue;
    }
    for (const scanned of group) {
      issues.push(
        makeIssue({
          code: ISSUE_CODES.duplicateProposal,
          params: { proposal_id: scanned.proposal.id, rule_id: ruleId },
          file: scanned.file,
        }),
      );
    }
  }
  return issues;
}

export function checkPendingProposals({
  proposals,
  rulesById,
  ruleFileNames,
}: PendingProposalCheckInput): readonly CheckIssue[] {
  const pending = proposals.filter((entry) => entry.proposal.status === "pending");
  const context: PendingRuleContext = { rulesById, ruleFileNames };
  const issues: CheckIssue[] = [];
  for (const scanned of pending) {
    issues.push(...checkPendingEntry(scanned, context));
  }
  issues.push(...checkDuplicateCreates(pending));
  return issues;
}
