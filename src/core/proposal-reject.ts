import { applyPendingDecisionLocked, commitDecision } from "#core/decision-journal.ts";
import { acquireDecisionLock, releaseDecisionLock } from "#core/decision-lock.ts";
import { defaultDeps, type Deps } from "#core/deps.ts";
import { buildLedgerEntry, serializeLedgerEntry } from "#core/ledger.ts";
import { proposalToMarkdown } from "#core/proposal-format.ts";
import {
  findCurrentRule,
  loadPendingProposal,
  markProposalDecided,
  normalizeDecisionNote,
  validateActor,
  verifyReviewToken,
  verifySnapshotLedger,
} from "#core/proposal-shared.ts";
import type { RejectProposalInput, RejectProposalResult } from "#core/proposals-types.ts";
import { err, ok, type Result } from "#core/result.ts";
import { LIMITS, type Proposal, type WorkspacePaths } from "#core/types.ts";

interface RejectIdentity {
  readonly actor: string;
  readonly reason: string | undefined;
}

function validateRejectIdentity(input: RejectProposalInput): Result<RejectIdentity> {
  const actor = validateActor(input.by);
  if (!actor.ok) {
    return actor;
  }
  const reason = normalizeDecisionNote(input.reason, "decision_note", LIMITS.maxDecisionNoteLength);
  if (!reason.ok) {
    return reason;
  }
  return ok({ actor: actor.value, reason: reason.value });
}

interface RejectedPlan {
  readonly proposal: Proposal;
  readonly ledgerLine: string;
  readonly ledgerSeq: number;
  readonly decidedAt: string;
}

interface RejectedPlanInput {
  readonly proposal: Proposal;
  readonly identity: RejectIdentity;
  readonly ledgerSeq: number;
  readonly lastHash: string;
  readonly nowIso: () => string;
}

function buildRejectedPlan({
  proposal,
  identity,
  ledgerSeq,
  lastHash,
  nowIso,
}: RejectedPlanInput): Result<RejectedPlan> {
  const decidedAt = nowIso();
  const entry = buildLedgerEntry({
    seq: ledgerSeq,
    ts: decidedAt,
    action: "reject",
    proposal_id: proposal.id,
    kind: proposal.kind,
    rule_id: proposal.rule_id,
    by: identity.actor,
    ...(identity.reason === undefined ? {} : { note: identity.reason }),
    prev_hash: lastHash,
  });
  if (!entry.ok) {
    return entry;
  }
  const decided = markProposalDecided({
    proposal,
    status: "rejected",
    decidedBy: identity.actor,
    decidedAt,
    decisionNote: identity.reason,
  });
  return ok({
    proposal: decided,
    ledgerLine: serializeLedgerEntry(entry.value),
    ledgerSeq: entry.value.seq,
    decidedAt,
  });
}

function rejectUnderLock(
  paths: WorkspacePaths,
  input: RejectProposalInput,
  deps: Deps,
  identity: RejectIdentity,
): Result<RejectProposalResult> {
  const recovered = applyPendingDecisionLocked(paths);
  if (!recovered.ok) {
    return recovered;
  }
  const pending = loadPendingProposal(paths, input.proposalId);
  if (!pending.ok) {
    return pending;
  }
  const { proposal, snapshot } = pending.value;
  const tokenError = verifyReviewToken(proposal, findCurrentRule(snapshot, proposal), input.reviewToken);
  if (tokenError !== undefined) {
    return err(tokenError);
  }
  const ledger = verifySnapshotLedger(snapshot);
  if (!ledger.ok) {
    return ledger;
  }
  const plan = buildRejectedPlan({
    proposal,
    identity,
    ledgerSeq: ledger.value.nextSeq,
    lastHash: ledger.value.lastHash,
    nowIso: deps.nowIso,
  });
  if (!plan.ok) {
    return plan;
  }
  return commitRejectedPlan(paths, plan.value);
}

function commitRejectedPlan(paths: WorkspacePaths, plan: RejectedPlan): Result<RejectProposalResult> {
  commitDecision(paths, {
    schema_version: 1,
    rule: null,
    ledgerLine: plan.ledgerLine,
    proposal: { id: plan.proposal.id, markdown: proposalToMarkdown(plan.proposal) },
  });
  return ok({
    proposalId: plan.proposal.id,
    status: "rejected",
    ruleId: plan.proposal.rule_id,
    ledgerSeq: plan.ledgerSeq,
    decidedAt: plan.decidedAt,
  });
}

export function rejectProposal(
  paths: WorkspacePaths,
  input: RejectProposalInput,
  deps: Deps = defaultDeps,
): Result<RejectProposalResult> {
  const identity = validateRejectIdentity(input);
  if (!identity.ok) {
    return identity;
  }
  const lock = acquireDecisionLock(paths, { timeoutMs: deps.lockTimeoutMs, staleMs: deps.lockStaleMs });
  if (!lock.ok) {
    return lock;
  }
  try {
    return rejectUnderLock(paths, input, deps, identity.value);
  } finally {
    releaseDecisionLock(lock.value);
  }
}
