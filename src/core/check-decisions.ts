import type { LedgerEntryAtLine } from "#core/check-ledger.ts";
import type { ScannedProposal } from "#core/check-proposals.ts";
import { makeIssue, type CheckIssue } from "#core/check-report.ts";
import { LEDGER_RELATIVE_PATH } from "#core/layout.ts";
import type { LedgerEntry, LedgerAction } from "#core/ledger.ts";
import { CHECK_REASONS } from "#core/reasons.ts";
import { ISSUE_CODES, type Proposal, type ProposalId, type ProposalStatus } from "#core/types.ts";

export interface ProposalDecisionCheckInput {
  readonly proposals: readonly ScannedProposal[];
  readonly ledgerEntries: readonly LedgerEntryAtLine[];
}

function expectedActionFor(status: ProposalStatus): LedgerAction | undefined {
  if (status === "approved") {
    return "approve";
  }
  if (status === "rejected") {
    return "reject";
  }
  return undefined;
}

function expectedStatusFor(action: LedgerAction): ProposalStatus {
  return action === "approve" ? "approved" : "rejected";
}

function checkDecidedProposals(
  proposals: readonly ScannedProposal[],
  ledgerEntries: readonly LedgerEntryAtLine[],
): readonly CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const { proposal, file } of proposals) {
    const expectedAction = expectedActionFor(proposal.status);
    if (expectedAction === undefined) {
      continue;
    }
    const hasEntry = ledgerEntries.some(
      ({ entry }) => entry.proposal_id === proposal.id && entry.action === expectedAction,
    );
    if (!hasEntry) {
      issues.push(
        makeIssue({
          code: ISSUE_CODES.proposalWithoutDecision,
          params: { proposal_id: proposal.id, status: proposal.status, expected_action: expectedAction },
          file,
        }),
      );
    }
  }
  return issues;
}

interface LedgerDecisionInput {
  readonly entry: LedgerEntry;
  readonly line: number;
  readonly proposalId: ProposalId;
}

interface DecisionIssueInput {
  readonly reason: string;
  readonly ledger: LedgerDecisionInput;
  readonly extra?: Readonly<Record<string, string | number>> | undefined;
}

function decisionIssue({ reason, ledger, extra = {} }: DecisionIssueInput): CheckIssue {
  const { entry, line, proposalId } = ledger;
  return makeIssue({
    code: ISSUE_CODES.decisionWithoutProposal,
    params: {
      reason,
      proposal_id: proposalId,
      action: entry.action,
      seq: entry.seq,
      line,
      ...extra,
    },
    file: LEDGER_RELATIVE_PATH,
    line,
  });
}

interface SingleDecisionInput {
  readonly ledgerEntry: LedgerEntryAtLine;
  readonly proposal: Proposal | undefined;
  readonly previousOccurrences: number;
}

function checkSingleDecision({
  ledgerEntry,
  proposal,
  previousOccurrences,
}: SingleDecisionInput): readonly CheckIssue[] {
  const { entry, line } = ledgerEntry;
  const issues: CheckIssue[] = [];
  const proposalId = entry.proposal_id;
  const ledger: LedgerDecisionInput = { entry, line, proposalId };
  if (proposal === undefined) {
    issues.push(decisionIssue({ reason: CHECK_REASONS.missing, ledger }));
    return issues;
  }
  const expectedStatus = expectedStatusFor(entry.action);
  if (proposal.status !== expectedStatus) {
    issues.push(
      decisionIssue({
        reason: CHECK_REASONS.statusMismatch,
        ledger,
        extra: { expected: expectedStatus, actual: proposal.status },
      }),
    );
  } else if (entry.kind !== proposal.kind || entry.rule_id !== proposal.rule_id) {
    issues.push(decisionIssue({ reason: CHECK_REASONS.contentMismatch, ledger }));
  }
  if (previousOccurrences > 0) {
    issues.push(decisionIssue({ reason: CHECK_REASONS.duplicate, ledger }));
  }
  return issues;
}

function proposalsById(proposals: readonly ScannedProposal[]): ReadonlyMap<ProposalId, Proposal> {
  const byId = new Map<ProposalId, Proposal>();
  for (const { proposal } of proposals) {
    if (!byId.has(proposal.id)) {
      byId.set(proposal.id, proposal);
    }
  }
  return byId;
}

function checkLedgerDecisions(
  proposals: readonly ScannedProposal[],
  ledgerEntries: readonly LedgerEntryAtLine[],
): readonly CheckIssue[] {
  const byId = proposalsById(proposals);
  const seen = new Map<ProposalId, number>();
  const issues: CheckIssue[] = [];
  for (const ledgerEntry of ledgerEntries) {
    const proposalId = ledgerEntry.entry.proposal_id;
    const previousOccurrences = seen.get(proposalId) ?? 0;
    issues.push(
      ...checkSingleDecision({
        ledgerEntry,
        proposal: byId.get(proposalId),
        previousOccurrences,
      }),
    );
    if (byId.has(proposalId)) {
      seen.set(proposalId, previousOccurrences + 1);
    }
  }
  return issues;
}

export function checkProposalDecisions({
  proposals,
  ledgerEntries,
}: ProposalDecisionCheckInput): readonly CheckIssue[] {
  return [...checkDecidedProposals(proposals, ledgerEntries), ...checkLedgerDecisions(proposals, ledgerEntries)];
}
