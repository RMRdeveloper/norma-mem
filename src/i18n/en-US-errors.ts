import { CONFLICT_REASONS, STALE_REASONS } from "#core/reasons.ts";
import {
  CLI_OPTIONS,
  CONFIG_SCHEMA_VERSION,
  ERROR_PARAM_KEYS,
  ERROR_REASONS,
  LIMITS,
  RELATION_TYPES,
  USAGE_REASONS,
  VALIDATION_REASONS,
  type ErrorParams,
} from "#core/types.ts";
import { SUPPORTED_LOCALES, getParam, type ErrorMessages } from "#i18n/types.ts";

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

export const enUSErrors: ErrorMessages = {
  projectNotFound: (params) => {
    const start = getParam(params, ERROR_PARAM_KEYS.start);
    const suffix = "Run `norma init` at the project root, use `init_project` over MCP, or pass --root.";
    return start === ""
      ? `Could not find norma/config.json. ${suffix}`
      : `Could not find norma/config.json walking up from ${start}. ${suffix}`;
  },
  invalidConfig: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return `The norma/config.json configuration is invalid: ${detail}.`;
    }
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    switch (reason) {
      case ERROR_REASONS.invalidLocale: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        return `The norma/config.json configuration is invalid: unsupported locale "${value}". Use "es" or "en-US".`;
      }
      case ERROR_REASONS.missingConfig:
        return "Could not find norma/config.json at the workspace root.";
      case ERROR_REASONS.invalidJson:
        return "norma/config.json does not contain valid JSON.";
      case ERROR_REASONS.unsupportedSchemaVersion: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        return value === ""
          ? `The schema version in norma/config.json is not supported; expected ${CONFIG_SCHEMA_VERSION}.`
          : `The schema version in norma/config.json is not supported: "${value}". Expected ${CONFIG_SCHEMA_VERSION}.`;
      }
      case ERROR_REASONS.invalidConfigShape:
        return "The norma/config.json configuration does not have the expected shape.";
      default:
        return "The norma/config.json configuration is invalid.";
    }
  },
  ruleNotFound: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    const suffix = "Use search or context if you do not know the ID; do not invent the rule.";
    return id === "" ? `Rule not found. ${suffix}` : `Rule not found: ${id}. ${suffix}`;
  },
  proposalNotFound: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? "Proposal not found. Use list_proposals or `norma review` to see available proposals."
      : `Proposal not found: ${id}. Use list_proposals or \`norma review\` to see available proposals.`;
  },
  proposalNotPending: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? "The proposal is no longer pending; only pending proposals can be approved or rejected."
      : `Proposal ${id} is no longer pending; only pending proposals can be approved or rejected.`;
  },
  confirmationRequired: () =>
    "This operation requires explicit confirmation from the person (confirm: true). Nothing was written.",
  validation: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return `The supplied data is not valid: ${detail}.`;
    }
    return renderValidationReason({
      params,
      reason: getParam(params, ERROR_PARAM_KEYS.reason),
      field: getParam(params, ERROR_PARAM_KEYS.field),
    });
  },
  invalidRelation: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return `The relation is not valid: ${detail}.`;
    }
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    switch (reason) {
      case VALIDATION_REASONS.relationsNotList:
        return "The relations field must be a list of {type, target} objects.";
      case VALIDATION_REASONS.invalidRelationItem:
        return "Each relation must be an object with exactly type and target.";
      case VALIDATION_REASONS.unsupportedRelationType: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        return `Unsupported relation type: "${value}". Use one of: ${RELATION_TYPES.join(", ")}.`;
      }
      case VALIDATION_REASONS.invalidRelationTarget: {
        const target = getParam(params, ERROR_PARAM_KEYS.target);
        return `The relation target is not a valid rule ID: "${target}".`;
      }
      case VALIDATION_REASONS.tooManyRelations:
        return `A rule allows at most ${LIMITS.maxRelations} relations.`;
      default:
        return "The relation is not valid.";
    }
  },
  brokenRelation: (params) => {
    const target = getParam(params, ERROR_PARAM_KEYS.target);
    return target === ""
      ? "The target rule does not exist. Create the target rule first or fix the target."
      : `The target rule does not exist: ${target}. Create the target rule first or fix the target.`;
  },
  selfReferencingRelation: (params) => {
    const target = getParam(params, ERROR_PARAM_KEYS.target);
    return target === "" ? "A rule cannot relate to itself." : `A rule cannot relate to itself: ${target}.`;
  },
  duplicateRelation: (params) => {
    const target = getParam(params, ERROR_PARAM_KEYS.target);
    return target === "" ? "The relation is duplicated." : `Duplicate relation to ${target}.`;
  },
  idConflict: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    if (reason === CONFLICT_REASONS.ruleExists) {
      return id === ""
        ? "The rule already exists; use kind=update or choose another ID."
        : `Rule ${id} already exists; use kind=update or choose another ID.`;
    }
    if (reason === CONFLICT_REASONS.pendingDuplicate) {
      return id === ""
        ? "A pending create proposal already exists for that rule."
        : `A pending create proposal already exists for rule ${id}.`;
    }
    if (reason === CONFLICT_REASONS.fileExists) {
      return id === ""
        ? "The proposal file already exists; try again."
        : `The file for proposal ${id} already exists; try again.`;
    }
    return id === ""
      ? "The given ID is already in use by a rule or a pending proposal."
      : `ID ${id} is already in use by a rule or a pending proposal.`;
  },
  staleProposal: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    const baseVersion = getParam(params, ERROR_PARAM_KEYS.baseVersion);
    const currentVersion = getParam(params, ERROR_PARAM_KEYS.currentVersion);
    const baseSha = getParam(params, ERROR_PARAM_KEYS.baseSha256);
    const currentSha = getParam(params, ERROR_PARAM_KEYS.currentSha256);
    let detail = `the rule changed since the proposal was created (base v${baseVersion || "?"} ${baseSha || "?"}; current v${currentVersion || "?"} ${currentSha || "?"})`;
    if (reason === STALE_REASONS.baseMissing) {
      detail = `the proposal has no base_version/base_sha256 for the rule it was created against (current v${currentVersion || "?"} ${currentSha || "?"})`;
    } else if (reason === STALE_REASONS.versionMismatch) {
      detail = `the rule is at v${currentVersion || "?"} and the proposal was created against v${baseVersion || "?"}`;
    } else if (reason === STALE_REASONS.contentMismatch) {
      detail = `the content of rule v${currentVersion || "?"} no longer matches the proposal's base hash`;
    }
    return `Proposal ${id || "given"} is stale: ${detail}. Nothing was applied; review the current rule and create a new proposal.`;
  },
  lockBusy: (params) => {
    const timeoutMs = getParam(params, ERROR_PARAM_KEYS.timeoutMs);
    return `Another process is modifying the memory and the decision lock was not acquired within ${timeoutMs || "?"} ms. Nothing was written; wait for the other decision to finish and try again.`;
  },
  unreadableMemory: (params) => {
    const count = getParam(params, ERROR_PARAM_KEYS.count);
    const files = getParam(params, ERROR_PARAM_KEYS.files);
    return `The memory has ${count || "some"} unreadable rule or proposal file(s): ${files || "run norma check"}. No partial results are returned and nothing is written; run \`norma check\` for details and repair those files.`;
  },
  invalidLedger: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    const base =
      detail === ""
        ? "The approval ledger (norma/ledger.jsonl) failed integrity verification."
        : `The approval ledger (norma/ledger.jsonl) failed integrity verification: ${detail}.`;
    return `${base} Nothing was written; inspect the ledger and run \`norma check\`.`;
  },
  toolUnavailable: (params) => {
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    return tool === ""
      ? "The requested tool is not available in the active MCP profile."
      : `Tool ${tool} is not available in the active MCP profile.`;
  },
  usage: (params) => {
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    switch (reason) {
      case USAGE_REASONS.invalidLocale: {
        const rawOption = getParam(params, ERROR_PARAM_KEYS.option);
        const option = rawOption === "" ? CLI_OPTIONS.lang : rawOption;
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        const rawSupported = getParam(params, ERROR_PARAM_KEYS.supported);
        const supported = rawSupported === "" ? SUPPORTED_LOCALES.join(", ") : rawSupported;
        return `Unsupported value for ${option}: "${value}". Use one of: ${supported}.`;
      }
      case USAGE_REASONS.unknownOption:
        return `Unknown option: ${getParam(params, ERROR_PARAM_KEYS.option)}. Use --help to see available options.`;
      case USAGE_REASONS.missingValue:
        return `Option ${getParam(params, ERROR_PARAM_KEYS.option)} requires a value.`;
      case USAGE_REASONS.missingRequiredOption:
        return `Missing required option ${getParam(params, ERROR_PARAM_KEYS.option)}. Use --help for usage.`;
      case USAGE_REASONS.missingArgument:
        return `Missing a required argument for command ${getParam(params, ERROR_PARAM_KEYS.value)}. Use --help for usage.`;
      case USAGE_REASONS.invalidOptionValue: {
        const option = getParam(params, ERROR_PARAM_KEYS.option);
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        const allowed = getParam(params, ERROR_PARAM_KEYS.allowed);
        return allowed === ""
          ? `Invalid value for ${option}: "${value}".`
          : `Invalid value for ${option}: "${value}". Allowed values: ${allowed}.`;
      }
      case USAGE_REASONS.conflictingOptions: {
        const option = getParam(params, ERROR_PARAM_KEYS.option);
        const other = getParam(params, ERROR_PARAM_KEYS.value);
        return `Option ${option} cannot be combined with ${other}.`;
      }
      case USAGE_REASONS.unexpectedArgument:
        return `Unexpected argument: ${getParam(params, ERROR_PARAM_KEYS.value)}. Use --help to see the syntax.`;
      case USAGE_REASONS.unknownCommand:
        return `Unknown command: ${getParam(params, ERROR_PARAM_KEYS.value)}. Use --help to see available commands.`;
      case USAGE_REASONS.missingCommand:
        return "Missing command. Use --help to see available commands.";
      default:
        return "Invalid command-line usage. Use --help to see the available options.";
    }
  },
  internal: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    const suffix = "Try again; if it persists, set NORMA_DEBUG=1 to see the diagnostics.";
    return detail === "" ? `Unexpected internal error. ${suffix}` : `Unexpected internal error: ${detail}. ${suffix}`;
  },
};
