import { RULES_RELATIVE_DIR } from "#core/layout.ts";
import { err, ok, type Result } from "#core/result.ts";
import { ERROR_PARAM_KEYS, LIMITS, VALIDATION_REASONS, type ProposalId, type RuleId } from "#core/types.ts";
import { validationError } from "#core/validation.ts";

const RULE_ID_PATTERN = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u;
const PROPOSAL_ID_PATTERN = /^P-\d{4,}$/u;

export function parseRuleId(value: unknown): Result<RuleId> {
  if (typeof value !== "string" || value.length > LIMITS.maxRuleIdLength || !RULE_ID_PATTERN.test(value)) {
    const params = typeof value === "string" ? { [ERROR_PARAM_KEYS.value]: value } : {};
    return err(validationError(VALIDATION_REASONS.invalidRuleId, params));
  }
  return ok(value as RuleId);
}

export function parseProposalId(value: unknown): Result<ProposalId> {
  if (typeof value !== "string" || !PROPOSAL_ID_PATTERN.test(value)) {
    const params = typeof value === "string" ? { [ERROR_PARAM_KEYS.value]: value } : {};
    return err(validationError(VALIDATION_REASONS.invalidProposalId, params));
  }
  return ok(value as ProposalId);
}

export function ruleFileName(id: RuleId): string {
  return `${id}.md`;
}

export function proposalFileName(id: ProposalId): string {
  return `${id}.md`;
}

export function ruleRelativePath(id: RuleId): string {
  return `${RULES_RELATIVE_DIR}/${ruleFileName(id)}`;
}
