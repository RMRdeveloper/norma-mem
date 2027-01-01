import { parseProposalId, proposalFileName } from "#core/ids.ts";
import { verifyLedger, type VerifiedLedger } from "#core/ledger.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { computeReviewToken } from "#core/proposal-review-token.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { loadReadableSnapshot, type WorkspaceSnapshot } from "#core/snapshot.ts";
import { listProposalFiles } from "#core/store.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  LIMITS,
  VALIDATION_REASONS,
  type Proposal,
  type ProposalId,
  type Rule,
  type WorkspacePaths,
} from "#core/types.ts";
import { validateMaxLength, validateRequiredText, validationError } from "#core/validation.ts";

export interface PendingProposalContext {
  readonly proposal: Proposal;
  readonly snapshot: WorkspaceSnapshot;
}

export function normalizeDecisionNote(
  value: string | undefined,
  field: string,
  maxLength: number,
): Result<string | undefined> {
  if (value !== undefined) {
    const lengthError = validateMaxLength(field, value, maxLength);
    if (lengthError !== undefined) {
      return err(lengthError);
    }
  }
  const normalized = value === undefined || value.trim() === "" ? undefined : value;
  return ok(normalized);
}

export function validateActor(by: string): Result<string> {
  const actorError = validateRequiredText("by", by, LIMITS.maxApprovedByLength);
  if (actorError !== undefined) {
    return err(actorError);
  }
  return ok(by);
}

export function readProposalById(paths: WorkspacePaths, id: ProposalId): Result<Proposal> {
  const expectedName = proposalFileName(id);
  const file = listProposalFiles(paths).find((entry) => entry.name === expectedName);
  if (file === undefined) {
    return err(new NormaError(ERROR_CODES.proposalNotFound, { [ERROR_PARAM_KEYS.id]: id }));
  }
  const parsed = parseProposal(file.content);
  if (!parsed.ok) {
    return parsed;
  }
  if (parsed.value.id !== id) {
    return err(validationError(VALIDATION_REASONS.invalidField, { [ERROR_PARAM_KEYS.field]: "id" }));
  }
  return ok(parsed.value);
}

export function loadPendingProposal(paths: WorkspacePaths, rawProposalId: string): Result<PendingProposalContext> {
  const idResult = parseProposalId(rawProposalId);
  if (!idResult.ok) {
    return err(idResult.error);
  }
  const snapshotResult = loadReadableSnapshot(paths);
  if (!snapshotResult.ok) {
    return snapshotResult;
  }
  const proposalResult = readProposalById(paths, idResult.value);
  if (!proposalResult.ok) {
    return proposalResult;
  }
  if (proposalResult.value.status !== "pending") {
    return err(new NormaError(ERROR_CODES.proposalNotPending, { [ERROR_PARAM_KEYS.id]: idResult.value }));
  }
  return ok({ proposal: proposalResult.value, snapshot: snapshotResult.value });
}

export function verifySnapshotLedger(snapshot: WorkspaceSnapshot): Result<VerifiedLedger> {
  return verifyLedger(snapshot.ledgerLines);
}

export function findCurrentRule(snapshot: WorkspaceSnapshot, proposal: Proposal): Rule | null {
  return snapshot.rules.find((rule) => rule.id === proposal.rule_id) ?? null;
}

export function verifyReviewToken(
  proposal: Proposal,
  currentRule: Rule | null,
  reviewToken: string | undefined,
): NormaError | undefined {
  if (reviewToken === undefined) {
    return undefined;
  }
  if (reviewToken === computeReviewToken({ proposal, currentRule })) {
    return undefined;
  }
  return new NormaError(ERROR_CODES.revisionRequired, {
    [ERROR_PARAM_KEYS.proposalId]: proposal.id,
    [ERROR_PARAM_KEYS.reason]: "mismatch",
  });
}

export interface DecidedProposalInput {
  readonly proposal: Proposal;
  readonly status: "approved" | "rejected";
  readonly decidedBy: string;
  readonly decidedAt: string;
  readonly decisionNote: string | undefined;
}

export function markProposalDecided({
  proposal,
  status,
  decidedBy,
  decidedAt,
  decisionNote,
}: DecidedProposalInput): Proposal {
  return {
    ...proposal,
    status,
    decided_by: decidedBy,
    decided_at: decidedAt,
    ...(decisionNote === undefined ? {} : { decision_note: decisionNote }),
  };
}
