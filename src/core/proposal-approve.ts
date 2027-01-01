import { applyPendingDecisionLocked, commitDecision } from "#core/decision-journal.ts";
import { acquireDecisionLock, releaseDecisionLock } from "#core/decision-lock.ts";
import { defaultDeps, type Deps } from "#core/deps.ts";
import { ruleRelativePath } from "#core/ids.ts";
import { buildLedgerEntry, serializeLedgerEntry, sha256Hex, type LedgerEntry } from "#core/ledger.ts";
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
import { findStaleConflict } from "#core/proposal-staleness.ts";
import type { ApproveProposalInput, ApproveProposalResult } from "#core/proposals-types.ts";
import { CONFLICT_REASONS } from "#core/reasons.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { buildRuleFromProposal } from "#core/rule-build.ts";
import { ruleToMarkdown } from "#core/rule-document.ts";
import { ruleFileExists } from "#core/store.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  LIMITS,
  type Proposal,
  type Rule,
  type RuleId,
  type WorkspacePaths,
} from "#core/types.ts";

interface ApprovedPlan {
  readonly proposal: Proposal;
  readonly rule: Rule;
  readonly ruleMarkdown: string;
  readonly ruleSha256: string;
  readonly ledgerLine: string;
  readonly ledgerSeq: number;
  readonly decidedAt: string;
}

interface ApproveContext {
  readonly paths: WorkspacePaths;
  readonly deps: Deps;
}

interface ApproveIdentity {
  readonly actor: string;
  readonly note: string | undefined;
}

interface CreateConflictInput {
  readonly paths: WorkspacePaths;
  readonly proposal: Proposal;
  readonly currentRule: Rule | null;
}

interface TargetConflictInput {
  readonly paths: WorkspacePaths;
  readonly proposal: Proposal;
  readonly currentRule: Rule | null;
}

interface DecideApprovedProposalInput {
  readonly proposal: Proposal;
  readonly identity: ApproveIdentity;
  readonly decidedAt: string;
}

function validateApproveIdentity(input: ApproveProposalInput): Result<ApproveIdentity> {
  const actor = validateActor(input.by);
  if (!actor.ok) {
    return actor;
  }
  const note = normalizeDecisionNote(input.note, "decision_note", LIMITS.maxDecisionNoteLength);
  if (!note.ok) {
    return note;
  }
  return ok({ actor: actor.value, note: note.value });
}

interface BuildPlanInput {
  readonly ctx: ApproveContext;
  readonly identity: ApproveIdentity;
  readonly proposal: Proposal;
  readonly currentRule: Rule | null;
  readonly existingRuleIds: ReadonlySet<RuleId>;
  readonly ledgerSeq: number;
  readonly lastHash: string;
}

interface ApprovalEntryInput {
  readonly proposal: Proposal;
  readonly identity: ApproveIdentity;
  readonly ruleVersion: number;
  readonly ruleSha256: string;
  readonly ledgerSeq: number;
  readonly lastHash: string;
  readonly decidedAt: string;
}

function buildApprovalEntry({
  proposal,
  identity,
  ruleVersion,
  ruleSha256: approvedSha256,
  ledgerSeq,
  lastHash,
  decidedAt,
}: ApprovalEntryInput): Result<LedgerEntry> {
  return buildLedgerEntry({
    seq: ledgerSeq,
    ts: decidedAt,
    action: "approve",
    proposal_id: proposal.id,
    kind: proposal.kind,
    rule_id: proposal.rule_id,
    rule_version: ruleVersion,
    by: identity.actor,
    ...(identity.note === undefined ? {} : { note: identity.note }),
    rule_sha256: approvedSha256,
    prev_hash: lastHash,
  });
}

function findCreateConflict({ paths, proposal, currentRule }: CreateConflictInput): NormaError | undefined {
  if (proposal.kind !== "create" || currentRule !== null || !ruleFileExists(paths, proposal.rule_id)) {
    return undefined;
  }
  return new NormaError(ERROR_CODES.idConflict, {
    [ERROR_PARAM_KEYS.id]: proposal.rule_id,
    [ERROR_PARAM_KEYS.reason]: CONFLICT_REASONS.ruleExists,
  });
}

function findTargetConflict({ paths, proposal, currentRule }: TargetConflictInput): NormaError | undefined {
  const stale = findStaleConflict({ proposal, currentRule });
  if (stale !== undefined) {
    return stale;
  }
  return findCreateConflict({ paths, proposal, currentRule });
}

function decideApprovedProposal({ proposal, identity, decidedAt }: DecideApprovedProposalInput): Proposal {
  return markProposalDecided({
    proposal,
    status: "approved",
    decidedBy: identity.actor,
    decidedAt,
    decisionNote: identity.note,
  });
}

function buildApprovedPlan({
  ctx,
  identity,
  proposal,
  currentRule,
  existingRuleIds,
  ledgerSeq,
  lastHash,
}: BuildPlanInput): Result<ApprovedPlan> {
  const conflict = findTargetConflict({ paths: ctx.paths, proposal, currentRule });
  if (conflict !== undefined) {
    return err(conflict);
  }
  const built = buildRuleFromProposal({
    current: currentRule,
    proposal,
    approvedBy: identity.actor,
    today: ctx.deps.today(),
    existingRuleIds,
  });
  if (!built.ok) {
    return built;
  }
  const builtRule = built.value;
  const ruleMarkdown = ruleToMarkdown(builtRule);
  const approvedSha256 = sha256Hex(ruleMarkdown);
  const decidedAt = ctx.deps.nowIso();
  const entry = buildApprovalEntry({
    proposal,
    identity,
    ruleVersion: builtRule.version,
    ruleSha256: approvedSha256,
    ledgerSeq,
    lastHash,
    decidedAt,
  });
  if (!entry.ok) {
    return entry;
  }
  return ok({
    proposal: decideApprovedProposal({ proposal, identity, decidedAt }),
    rule: builtRule,
    ruleMarkdown,
    ruleSha256: approvedSha256,
    ledgerLine: serializeLedgerEntry(entry.value),
    ledgerSeq: entry.value.seq,
    decidedAt,
  });
}

function approveUnderLock(
  paths: WorkspacePaths,
  input: ApproveProposalInput,
  deps: Deps,
  identity: ApproveIdentity,
): Result<ApproveProposalResult> {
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
  const currentRule = findCurrentRule(snapshot, proposal);
  const existingRuleIds = new Set(snapshot.rules.map((rule) => rule.id));
  const plan = buildApprovedPlan({
    ctx: { paths, deps },
    identity,
    proposal,
    currentRule,
    existingRuleIds,
    ledgerSeq: ledger.value.nextSeq,
    lastHash: ledger.value.lastHash,
  });
  if (!plan.ok) {
    return plan;
  }
  return commitApprovedPlan(paths, identity, plan.value);
}

function commitApprovedPlan(
  paths: WorkspacePaths,
  identity: ApproveIdentity,
  approved: ApprovedPlan,
): Result<ApproveProposalResult> {
  commitDecision(paths, {
    schema_version: 1,
    rule: { id: approved.rule.id, markdown: approved.ruleMarkdown },
    ledgerLine: approved.ledgerLine,
    proposal: { id: approved.proposal.id, markdown: proposalToMarkdown(approved.proposal) },
  });
  return ok({
    proposalId: approved.proposal.id,
    status: "approved",
    ruleId: approved.rule.id,
    ruleVersion: approved.rule.version,
    ruleSha256: approved.ruleSha256,
    file: ruleRelativePath(approved.rule.id),
    ledgerSeq: approved.ledgerSeq,
    decidedAt: approved.decidedAt,
  });
}

export function approveProposal(
  paths: WorkspacePaths,
  input: ApproveProposalInput,
  deps: Deps = defaultDeps,
): Result<ApproveProposalResult> {
  const identity = validateApproveIdentity(input);
  if (!identity.ok) {
    return identity;
  }
  const lock = acquireDecisionLock(paths, { timeoutMs: deps.lockTimeoutMs, staleMs: deps.lockStaleMs });
  if (!lock.ok) {
    return lock;
  }
  try {
    return approveUnderLock(paths, input, deps, identity.value);
  } finally {
    releaseDecisionLock(lock.value);
  }
}
