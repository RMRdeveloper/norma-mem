import { STALE_REASONS } from "#core/reasons.ts";
import { NormaError } from "#core/result.ts";
import { ruleSha256 } from "#core/rule-build.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, type Proposal, type Rule } from "#core/types.ts";

interface StaleConflictInput {
  readonly proposal: Proposal;
  readonly currentRule: Rule | null;
}

function staleProposalError(proposal: Proposal, currentRule: Rule, reason: string): NormaError {
  return new NormaError(ERROR_CODES.staleProposal, {
    [ERROR_PARAM_KEYS.id]: proposal.id,
    [ERROR_PARAM_KEYS.ruleId]: proposal.rule_id,
    [ERROR_PARAM_KEYS.reason]: reason,
    ...(proposal.base_version === undefined ? {} : { [ERROR_PARAM_KEYS.baseVersion]: proposal.base_version }),
    ...(proposal.base_sha256 === undefined ? {} : { [ERROR_PARAM_KEYS.baseSha256]: proposal.base_sha256 }),
    [ERROR_PARAM_KEYS.currentVersion]: currentRule.version,
    [ERROR_PARAM_KEYS.currentSha256]: ruleSha256(currentRule),
  });
}

export function findStaleConflict({ proposal, currentRule }: StaleConflictInput): NormaError | undefined {
  if (proposal.kind === "create" || currentRule === null || currentRule.status !== "active") {
    return undefined;
  }
  if (proposal.base_version === undefined || proposal.base_sha256 === undefined) {
    return staleProposalError(proposal, currentRule, STALE_REASONS.baseMissing);
  }
  if (proposal.base_version !== currentRule.version) {
    return staleProposalError(proposal, currentRule, STALE_REASONS.versionMismatch);
  }
  if (proposal.base_sha256 !== ruleSha256(currentRule)) {
    return staleProposalError(proposal, currentRule, STALE_REASONS.contentMismatch);
  }
  return undefined;
}
