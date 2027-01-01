import { defaultDeps, type Deps } from "#core/deps.ts";
import { buildLedgerEntry, serializeLedgerEntry } from "#core/ledger.ts";
import { proposalToMarkdown } from "#core/proposal-format.ts";
import {
  loadPendingProposal,
  markProposalDecided,
  normalizeDecisionNote,
  validateActor,
  verifySnapshotLedger,
} from "#core/proposal-shared.ts";
import type { RejectProposalInput, RejectProposalResult } from "#core/proposals-types.ts";
import { err, ok, type Result } from "#core/result.ts";
import { appendLedgerLine, writeProposalAtomic } from "#core/store.ts";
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

export function rejectProposal(
  paths: WorkspacePaths,
  input: RejectProposalInput,
  deps: Deps = defaultDeps,
): Result<RejectProposalResult> {
  const identity = validateRejectIdentity(input);
  if (!identity.ok) {
    return identity;
  }
  const pending = loadPendingProposal(paths, input.proposalId);
  if (!pending.ok) {
    return pending;
  }
  const { proposal, snapshot } = pending.value;
  const ledger = verifySnapshotLedger(snapshot);
  if (!ledger.ok) {
    return err(ledger.error);
  }
  const plan = buildRejectedPlan({
    proposal,
    identity: identity.value,
    ledgerSeq: ledger.value.nextSeq,
    lastHash: ledger.value.lastHash,
    nowIso: deps.nowIso,
  });
  if (!plan.ok) {
    return plan;
  }
  appendLedgerLine(paths, plan.value.ledgerLine);
  writeProposalAtomic(paths, plan.value.proposal.id, proposalToMarkdown(plan.value.proposal));
  return ok({
    proposalId: plan.value.proposal.id,
    status: "rejected",
    ruleId: plan.value.proposal.rule_id,
    ledgerSeq: plan.value.ledgerSeq,
    decidedAt: plan.value.decidedAt,
  });
}
