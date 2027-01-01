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
} from "#core/types.ts";
import { appendValidationGuidance, renderValidationMessage } from "#i18n/en-US-error-details.ts";
import { SUPPORTED_LOCALES, getParam, type ErrorMessages } from "#i18n/types.ts";

export const enUSErrors: ErrorMessages = {
  projectNotFound: (params) => {
    const start = getParam(params, ERROR_PARAM_KEYS.start);
    const suffix =
      "Run `norma init` at the project root, call `norma_init_project` over MCP with `{}`, or pass --root.";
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
    const suffix =
      'Use `norma_search_rules` with `{"query":"billing"}` or `norma_context` with `{"task":"billing"}` to locate it, and `norma_get_rule` with `{"rule_id":"REG-FAC-001"}` to read it; do not invent the rule.';
    return id === "" ? `Rule not found. ${suffix}` : `Rule not found: ${id}. ${suffix}`;
  },
  proposalNotFound: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? 'Proposal not found. Call `norma_list_proposals` with `{"status":"pending"}` or `{"status":"all"}` and `norma_review_proposal` with `{"proposal_id":"P-0001"}` to review it, or use `norma review`.'
      : `Proposal not found: ${id}. Call \`norma_list_proposals\` with \`{"status":"pending"}\` or \`{"status":"all"}\` and \`norma_review_proposal\` with \`{"proposal_id":"${id}"}\` to review it, or use \`norma review\`.`;
  },
  proposalNotPending: (params) => {
    const id = getParam(params, ERROR_PARAM_KEYS.id);
    return id === ""
      ? 'The proposal is no longer pending; only pending proposals can be approved or rejected. Call `norma_list_proposals` with `{"status":"pending"}` to see pending proposals; nothing was written.'
      : `Proposal ${id} is no longer pending; only pending proposals can be approved or rejected. Call \`norma_list_proposals\` with \`{"status":"pending"}\` to see pending proposals; nothing was written.`;
  },
  confirmationRequired: (params) => {
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    const example = getParam(params, ERROR_PARAM_KEYS.example);
    const base = "This operation requires explicit confirmation from the person (confirm: true). Nothing was written.";
    if (tool === "") {
      return base;
    }
    const repeated =
      example === ""
        ? `Show the person the summary and the diff, ask for confirmation, and repeat the call to \`${tool}\` with \`confirm: true\`.`
        : `Show the person the summary and the diff, ask for confirmation, and repeat the call to \`${tool}\` with \`confirm: true\`, for example \`${example}\`.`;
    return `${base} ${repeated}`;
  },
  revisionRequired: (params) => {
    const proposalId = getParam(params, ERROR_PARAM_KEYS.proposalId) || "P-0001";
    const tool = getParam(params, ERROR_PARAM_KEYS.tool) || "norma_approve_proposal";
    const example =
      getParam(params, ERROR_PARAM_KEYS.example) ||
      `{"proposal_id":"${proposalId}","approved_by":"Ana Perez","review_token":"<review_token>","confirm":true}`;
    return `Proposal ${proposalId} requires a prior review of its current version: the review token is missing or no longer matches because the proposal or the rule changed. Nothing was written. First call \`norma_review_proposal\` with \`{"proposal_id":"${proposalId}"}\`, show the person the summary and the diff, and repeat the call to \`${tool}\` with the returned \`review_token\`, \`confirm: true\`, and the name provided by the person; for example \`${example}\`.`;
  },
  validation: (params) => {
    return renderValidationMessage(params);
  },
  invalidRelation: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    if (detail !== "") {
      return appendValidationGuidance(`The relation is not valid: ${detail}.`, params);
    }
    const reason = getParam(params, ERROR_PARAM_KEYS.reason);
    let base = "The relation is not valid.";
    switch (reason) {
      case VALIDATION_REASONS.relationsNotList:
        base = "The relations field must be a list of {type, target} objects.";
        break;
      case VALIDATION_REASONS.invalidRelationItem:
        base = "Each relation must be an object with exactly type and target.";
        break;
      case VALIDATION_REASONS.unsupportedRelationType: {
        const value = getParam(params, ERROR_PARAM_KEYS.value);
        base = `Unsupported relation type: "${value}". Use one of: ${RELATION_TYPES.join(", ")}.`;
        break;
      }
      case VALIDATION_REASONS.invalidRelationTarget: {
        const target = getParam(params, ERROR_PARAM_KEYS.target);
        base = `The relation target is not a valid rule ID: "${target}".`;
        break;
      }
      case VALIDATION_REASONS.tooManyRelations:
        base = `A rule allows at most ${LIMITS.maxRelations} relations.`;
        break;
      default:
        base = "The relation is not valid.";
        break;
    }
    return appendValidationGuidance(base, params);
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
    const ruleId = getParam(params, ERROR_PARAM_KEYS.ruleId) || "REG-FAC-001";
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
    return `Proposal ${id || "given"} is stale: ${detail}. Nothing was applied; call \`norma_get_rule\` with \`{"rule_id":"${ruleId}"}\` to review the current rule and create a new proposal with \`norma_propose_change\`.`;
  },
  lockBusy: (params) => {
    const timeoutMs = getParam(params, ERROR_PARAM_KEYS.timeoutMs);
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    const example = getParam(params, ERROR_PARAM_KEYS.example);
    const retry =
      tool === ""
        ? "try again."
        : example === ""
          ? `try again with \`${tool}\`.`
          : `try again with \`${tool}\`, for example \`${example}\`.`;
    return `Another process is modifying the memory and the decision lock was not acquired within ${timeoutMs || "?"} ms. Nothing was written; wait for the other decision to finish and ${retry}`;
  },
  unreadableMemory: (params) => {
    const count = getParam(params, ERROR_PARAM_KEYS.count);
    const files = getParam(params, ERROR_PARAM_KEYS.files);
    return `The memory has ${count || "some"} unreadable rule or proposal file(s): ${files || "run norma check"}. No partial results are returned and nothing is written; run \`norma check\` or call \`norma_check\` with \`{}\` for details and repair those files.`;
  },
  invalidLedger: (params) => {
    const detail = getParam(params, ERROR_PARAM_KEYS.detail);
    const base =
      detail === ""
        ? "The approval ledger (norma/ledger.jsonl) failed integrity verification."
        : `The approval ledger (norma/ledger.jsonl) failed integrity verification: ${detail}.`;
    return `${base} Nothing was written; inspect the ledger and run \`norma_check\` with \`{}\` or \`norma check\`.`;
  },
  toolUnavailable: (params) => {
    const tool = getParam(params, ERROR_PARAM_KEYS.tool);
    const profile = getParam(params, ERROR_PARAM_KEYS.profile);
    const subject = tool === "" ? "The requested tool" : `Tool ${tool}`;
    const active = profile === "" ? "the active MCP profile" : `the active MCP profile (${profile})`;
    return `${subject} is not available in ${active} or does not exist. Check tools/list and call an available tool, for example \`norma_context\` with \`{"task":"billing rules"}\`; nothing was written.`;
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
