import { PROPOSAL_FIELDS, type ProposalFields } from "#core/proposal-format.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { LIMITS, VALIDATION_REASONS, type ProposalKind } from "#core/types.ts";
import { fieldError, isValidUtcTimestamp, validateMaxLength, validateRequiredText } from "#core/validation.ts";

export interface ProposalTexts {
  readonly source: string | undefined;
  readonly rationale: string | undefined;
  readonly baseVersion: number | undefined;
  readonly baseSha256: string | undefined;
  readonly decidedBy: string | undefined;
  readonly decidedAt: string | undefined;
  readonly decisionNote: string | undefined;
}

function validateBasePair(fields: ProposalFields): Result<Pick<ProposalTexts, "baseVersion" | "baseSha256">> {
  const baseVersion = fields[PROPOSAL_FIELDS.baseVersion];
  const baseSha256 = fields[PROPOSAL_FIELDS.baseSha256];
  if ((baseVersion === undefined) !== (baseSha256 === undefined)) {
    return err(
      fieldError(
        baseVersion === undefined ? PROPOSAL_FIELDS.baseVersion : PROPOSAL_FIELDS.baseSha256,
        VALIDATION_REASONS.invalidField,
      ),
    );
  }
  return ok({ baseVersion, baseSha256 });
}

export function validateProposalTexts(fields: ProposalFields): Result<ProposalTexts> {
  const source = fields[PROPOSAL_FIELDS.source];
  if (source !== undefined) {
    const sourceError = validateMaxLength(PROPOSAL_FIELDS.source, source, LIMITS.maxSourceLength);
    if (sourceError !== undefined) {
      return err(sourceError);
    }
  }
  const rationale = fields[PROPOSAL_FIELDS.rationale];
  if (rationale !== undefined) {
    const rationaleError = validateMaxLength(PROPOSAL_FIELDS.rationale, rationale, LIMITS.maxRationaleLength);
    if (rationaleError !== undefined) {
      return err(rationaleError);
    }
  }
  const decidedBy = fields[PROPOSAL_FIELDS.decidedBy];
  if (decidedBy !== undefined) {
    const decidedByError = validateRequiredText(PROPOSAL_FIELDS.decidedBy, decidedBy, LIMITS.maxApprovedByLength);
    if (decidedByError !== undefined) {
      return err(decidedByError);
    }
  }
  const decidedAt = fields[PROPOSAL_FIELDS.decidedAt];
  if (decidedAt !== undefined && !isValidUtcTimestamp(decidedAt)) {
    return err(fieldError(PROPOSAL_FIELDS.decidedAt, VALIDATION_REASONS.invalidTimestamp));
  }
  const decisionNote = fields[PROPOSAL_FIELDS.decisionNote];
  if (decisionNote !== undefined) {
    const decisionNoteError = validateMaxLength(
      PROPOSAL_FIELDS.decisionNote,
      decisionNote,
      LIMITS.maxDecisionNoteLength,
    );
    if (decisionNoteError !== undefined) {
      return err(decisionNoteError);
    }
  }
  const base = validateBasePair(fields);
  if (!base.ok) {
    return base;
  }
  return ok({ source, rationale, ...base.value, decidedBy, decidedAt, decisionNote });
}

export function validateBaseFields(kind: ProposalKind, texts: ProposalTexts): NormaError | undefined {
  if (kind === "create" && (texts.baseVersion !== undefined || texts.baseSha256 !== undefined)) {
    return fieldError(PROPOSAL_FIELDS.baseVersion, VALIDATION_REASONS.invalidField);
  }
  return undefined;
}
