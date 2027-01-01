import { ERROR_PARAM_KEYS, VALIDATION_REASONS, type ErrorParams } from "#core/types.ts";
import { getParam } from "#i18n/types.ts";

function renderRuleStateReason(reason: string, params: ErrorParams): string | undefined {
  switch (reason) {
    case VALIDATION_REASONS.ruleNotFound: {
      const id = getParam(params, ERROR_PARAM_KEYS.id);
      return id === ""
        ? "The indicated rule does not exist; use kind=create to create a new rule."
        : `Rule ${id} does not exist; use kind=create to create a new rule.`;
    }
    case VALIDATION_REASONS.ruleNotActive: {
      const id = getParam(params, ERROR_PARAM_KEYS.id);
      return id === ""
        ? "The rule is not active; only active rules can be updated or deprecated."
        : `Rule ${id} is not active; only active rules can be updated or deprecated.`;
    }
    case VALIDATION_REASONS.noChanges:
      return "The update proposal does not introduce any change compared with the current rule.";
    default:
      return undefined;
  }
}

interface ValidationReasonInput {
  readonly params: ErrorParams;
  readonly reason: string;
  readonly field: string;
}

function renderValidationReason({ params, reason, field }: ValidationReasonInput): string {
  const stateReason = renderRuleStateReason(reason, params);
  if (stateReason !== undefined) {
    return stateReason;
  }
  switch (reason) {
    case VALIDATION_REASONS.invalidRuleId:
      return "The rule ID is not valid. Use uppercase letters, digits, and hyphens, for example REG-FAC-001.";
    case VALIDATION_REASONS.invalidProposalId:
      return "The proposal ID is not valid. Use the format P-0001.";
    case VALIDATION_REASONS.missingFrontmatter:
      return "The file has no YAML frontmatter delimited by ---.";
    case VALIDATION_REASONS.unterminatedFrontmatter:
      return "The YAML frontmatter is not closed with ---.";
    case VALIDATION_REASONS.invalidYaml:
      return "The YAML frontmatter could not be parsed.";
    case VALIDATION_REASONS.invalidFrontmatter:
      return "The YAML frontmatter must be a mapping of fields.";
    case VALIDATION_REASONS.empty:
      return field === "" ? "A required field is empty." : `The "${field}" field cannot be empty.`;
    case VALIDATION_REASONS.tooLong:
      return field === ""
        ? "A field exceeds the maximum allowed length."
        : `The "${field}" field exceeds the maximum allowed length.`;
    case VALIDATION_REASONS.tooManyItems:
      return field === ""
        ? "A list exceeds the maximum allowed number of items."
        : `The "${field}" field exceeds the maximum allowed number of items.`;
    case VALIDATION_REASONS.invalidDate:
      return field === ""
        ? "A date is not valid; use the YYYY-MM-DD format."
        : `The "${field}" field must be a valid YYYY-MM-DD date.`;
    case VALIDATION_REASONS.invalidTimestamp:
      return field === ""
        ? "A timestamp is not valid; use ISO 8601 UTC."
        : `The "${field}" field must be a valid ISO 8601 UTC timestamp.`;
    default:
      return field === "" ? "The supplied data is not valid." : `The "${field}" field has an invalid type or value.`;
  }
}

export function appendValidationGuidance(base: string, params: ErrorParams): string {
  const tool = getParam(params, ERROR_PARAM_KEYS.tool);
  if (tool === "") {
    return base;
  }
  const field = getParam(params, ERROR_PARAM_KEYS.field);
  const example = getParam(params, ERROR_PARAM_KEYS.example);
  const subject = field === "" ? "the indicated fields" : `the "${field}" field`;
  const call = example === "" ? `\`${tool}\`` : `\`${tool}\`, for example \`${example}\``;
  return `${base} Check ${subject} and call ${call} again.`;
}

export function renderValidationMessage(params: ErrorParams): string {
  const detail = getParam(params, ERROR_PARAM_KEYS.detail);
  if (detail !== "") {
    return appendValidationGuidance(`The supplied data is not valid: ${detail}.`, params);
  }
  const base = renderValidationReason({
    params,
    reason: getParam(params, ERROR_PARAM_KEYS.reason),
    field: getParam(params, ERROR_PARAM_KEYS.field),
  });
  return appendValidationGuidance(base, params);
}
