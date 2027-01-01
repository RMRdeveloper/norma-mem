import { diffLines } from "#core/diff.ts";
import { parseProposalId } from "#core/ids.ts";
import { readProposalById } from "#core/proposal-shared.ts";
import type {
  ListProposalsInput,
  ProposalListResult,
  ProposalSummary,
  ReviewProposalInput,
  ReviewProposalResult,
} from "#core/proposals-types.ts";
import { err, ok, type Result } from "#core/result.ts";
import { loadReadableSnapshot } from "#core/snapshot.ts";
import {
  PROPOSAL_STATUSES,
  VALIDATION_REASONS,
  type Proposal,
  type ProposalStatus,
  type WorkspacePaths,
} from "#core/types.ts";
import { fieldError } from "#core/validation.ts";

export const DEFAULT_PROPOSAL_LIST_LIMIT = 20;
export const MAX_PROPOSAL_LIST_LIMIT = 50;

const ALL_STATUSES = "all";

type ProposalStatusFilter = ProposalStatus | typeof ALL_STATUSES;

function isStatusFilter(value: string): value is ProposalStatusFilter {
  return value === ALL_STATUSES || PROPOSAL_STATUSES.some((status) => status === value);
}

function resolveStatusFilter(raw: string | undefined): Result<ProposalStatusFilter> {
  if (raw === undefined) {
    return ok("pending");
  }
  if (!isStatusFilter(raw)) {
    return err(fieldError("status", VALIDATION_REASONS.invalidField));
  }
  return ok(raw);
}

function resolveListLimit(raw: number | undefined): Result<number> {
  if (raw === undefined) {
    return ok(DEFAULT_PROPOSAL_LIST_LIMIT);
  }
  if (!Number.isInteger(raw) || raw < 1 || raw > MAX_PROPOSAL_LIST_LIMIT) {
    return err(fieldError("limit", VALIDATION_REASONS.invalidField));
  }
  return ok(raw);
}

function resolveListOffset(raw: number | undefined): Result<number> {
  if (raw === undefined) {
    return ok(0);
  }
  if (!Number.isInteger(raw) || raw < 0) {
    return err(fieldError("offset", VALIDATION_REASONS.invalidField));
  }
  return ok(raw);
}

function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function compareProposals(left: Proposal, right: Proposal): number {
  const leftTime = Date.parse(left.created_at);
  const rightTime = Date.parse(right.created_at);
  if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) {
    return leftTime < rightTime ? -1 : 1;
  }
  return compareText(left.id, right.id);
}

function summarizeProposal(proposal: Proposal): ProposalSummary {
  return {
    id: proposal.id,
    kind: proposal.kind,
    status: proposal.status,
    ruleId: proposal.rule_id,
    title: proposal.title,
    author: proposal.author,
    createdAt: proposal.created_at,
    ...(proposal.decided_by === undefined ? {} : { decidedBy: proposal.decided_by }),
    ...(proposal.decided_at === undefined ? {} : { decidedAt: proposal.decided_at }),
    ...(proposal.decision_note === undefined ? {} : { decisionNote: proposal.decision_note }),
  };
}

export function listProposals(paths: WorkspacePaths, input: ListProposalsInput = {}): Result<ProposalListResult> {
  const statusResult = resolveStatusFilter(input.status);
  if (!statusResult.ok) {
    return statusResult;
  }
  const limitResult = resolveListLimit(input.limit);
  if (!limitResult.ok) {
    return limitResult;
  }
  const offsetResult = resolveListOffset(input.offset);
  if (!offsetResult.ok) {
    return offsetResult;
  }
  const snapshot = loadReadableSnapshot(paths);
  if (!snapshot.ok) {
    return snapshot;
  }
  const matching = snapshot.value.proposals
    .filter((proposal) => statusResult.value === ALL_STATUSES || proposal.status === statusResult.value)
    .toSorted(compareProposals);
  return ok({
    total: matching.length,
    proposals: matching
      .slice(offsetResult.value, offsetResult.value + limitResult.value)
      .map((proposal) => summarizeProposal(proposal)),
  });
}

export function listAllProposals(
  paths: WorkspacePaths,
  input: Pick<ListProposalsInput, "status"> = {},
): Result<readonly ProposalSummary[]> {
  const summaries: ProposalSummary[] = [];
  let offset = 0;
  while (true) {
    const listed = listProposals(paths, {
      ...(input.status === undefined ? {} : { status: input.status }),
      limit: MAX_PROPOSAL_LIST_LIMIT,
      offset,
    });
    if (!listed.ok) {
      return listed;
    }
    const page = listed.value.proposals;
    summaries.push(...page);
    offset += page.length;
    if (page.length === 0 || offset >= listed.value.total) {
      return ok(summaries);
    }
  }
}

export function reviewProposal(paths: WorkspacePaths, input: ReviewProposalInput): Result<ReviewProposalResult> {
  const idResult = parseProposalId(input.proposalId);
  if (!idResult.ok) {
    return idResult;
  }
  const snapshot = loadReadableSnapshot(paths);
  if (!snapshot.ok) {
    return snapshot;
  }
  const proposalResult = readProposalById(paths, idResult.value);
  if (!proposalResult.ok) {
    return proposalResult;
  }
  const proposal = proposalResult.value;
  const currentRule = snapshot.value.rules.find((rule) => rule.id === proposal.rule_id);
  const currentBody = currentRule?.body;
  const diff =
    proposal.kind === "update"
      ? diffLines(currentRule?.body ?? "", proposal.body, {
          fromLabel: input.diffLabels?.fromLabel,
          toLabel: input.diffLabels?.toLabel,
        })
      : undefined;
  return ok({
    proposal,
    ...(currentRule === undefined ? {} : { currentRule, currentBody }),
    ...(diff === undefined ? {} : { diff }),
  });
}
