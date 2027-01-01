import { hasFlag, optionValue, optionValues, type ParsedCommandLine } from "#cli/args.ts";
import {
  DEFAULT_LIST_STATUS,
  DEFAULT_PROPOSAL_KIND,
  DEFAULT_REVIEW_STATUS,
  LIST_STATUS_FILTERS,
  MAX_CONTEXT_LIMIT,
  MAX_SEARCH_LIMIT,
  REVIEW_STATUS_FILTERS,
  type ListStatusFilter,
  type ReviewStatusFilter,
} from "#cli/limits.ts";
import { parseEnumOption, parseLimitOption } from "#cli/option-values.ts";
import { OPTION, type WorkspaceCommand } from "#cli/options.ts";
import { conflictingOptionsError, missingArgumentError, missingRequiredOptionError } from "#cli/usage.ts";
import { DEFAULT_CONTEXT_LIMIT } from "#core/context.ts";
import { err, ok, type Result } from "#core/result.ts";
import { DEFAULT_SEARCH_LIMIT } from "#core/search.ts";
import { PROPOSAL_KINDS, assertNever, type ProposalKind } from "#core/types.ts";

export interface CheckUsage {
  readonly command: "check";
}

export interface SearchUsage {
  readonly command: "search";
  readonly limit: number;
}

export interface ContextUsage {
  readonly command: "context";
  readonly limit: number;
}

export interface ShowUsage {
  readonly command: "show";
  readonly id: string;
  readonly raw: boolean;
}

export interface ListUsage {
  readonly command: "list";
  readonly status: ListStatusFilter;
}

export interface ProposeUsage {
  readonly command: "propose";
  readonly kind: ProposalKind;
  readonly ruleId: string;
}

export interface ReviewUsage {
  readonly command: "review";
  readonly status: ReviewStatusFilter;
  readonly proposalId: string | undefined;
}

export interface ApproveUsage {
  readonly command: "approve";
  readonly proposalId: string;
  readonly by: string;
}

export interface RejectUsage {
  readonly command: "reject";
  readonly proposalId: string;
  readonly by: string;
}

export type WorkspaceUsage =
  | CheckUsage
  | SearchUsage
  | ContextUsage
  | ShowUsage
  | ListUsage
  | ProposeUsage
  | ReviewUsage
  | ApproveUsage
  | RejectUsage;

interface LimitResolutionInput {
  readonly parsed: ParsedCommandLine;
  readonly max: number;
  readonly defaultValue: number;
}

function resolveLimit({ parsed, max, defaultValue }: LimitResolutionInput): Result<number> {
  return parseLimitOption({
    raw: optionValue(parsed, OPTION.limit),
    option: OPTION.limit,
    defaultValue,
    max,
  });
}

function resolveListUsage(parsed: ParsedCommandLine): Result<ListUsage> {
  const status = parseEnumOption({
    raw: optionValue(parsed, OPTION.status),
    allowed: LIST_STATUS_FILTERS,
    option: OPTION.status,
    defaultValue: DEFAULT_LIST_STATUS,
  });
  if (!status.ok) {
    return status;
  }
  return ok({ command: "list", status: status.value });
}

function resolveReviewUsage(parsed: ParsedCommandLine): Result<ReviewUsage> {
  const status = parseEnumOption({
    raw: optionValue(parsed, OPTION.status),
    allowed: REVIEW_STATUS_FILTERS,
    option: OPTION.status,
    defaultValue: DEFAULT_REVIEW_STATUS,
  });
  if (!status.ok) {
    return status;
  }
  return ok({ command: "review", status: status.value, proposalId: parsed.positionals[0] });
}

function resolveProposeUsage(parsed: ParsedCommandLine): Result<ProposeUsage> {
  const kind = parseEnumOption({
    raw: optionValue(parsed, OPTION.kind),
    allowed: PROPOSAL_KINDS,
    option: OPTION.kind,
    defaultValue: DEFAULT_PROPOSAL_KIND,
  });
  if (!kind.ok) {
    return kind;
  }
  const ruleId = optionValue(parsed, OPTION.id);
  if (ruleId === undefined) {
    return err(missingRequiredOptionError(OPTION.id));
  }
  if (hasFlag(parsed, OPTION.clearRelations) && optionValues(parsed, OPTION.relation).length > 0) {
    return err(conflictingOptionsError(OPTION.clearRelations, OPTION.relation));
  }
  if (optionValue(parsed, OPTION.body) !== undefined && optionValue(parsed, OPTION.bodyFile) !== undefined) {
    return err(conflictingOptionsError(OPTION.body, OPTION.bodyFile));
  }
  return ok({ command: "propose", kind: kind.value, ruleId });
}

function resolveActorUsage(
  parsed: ParsedCommandLine,
  command: "approve" | "reject",
): Result<ApproveUsage | RejectUsage> {
  const proposalId = parsed.positionals[0];
  if (proposalId === undefined) {
    return err(missingArgumentError(command));
  }
  const by = optionValue(parsed, OPTION.by);
  if (by === undefined || by.trim() === "") {
    return err(missingRequiredOptionError(OPTION.by));
  }
  return ok({ command, proposalId, by });
}

export function resolveWorkspaceUsage(parsed: ParsedCommandLine, command: WorkspaceCommand): Result<WorkspaceUsage> {
  switch (command) {
    case "check":
      return ok({ command: "check" });
    case "search": {
      const limit = resolveLimit({ parsed, max: MAX_SEARCH_LIMIT, defaultValue: DEFAULT_SEARCH_LIMIT });
      return limit.ok ? ok({ command: "search", limit: limit.value }) : limit;
    }
    case "context": {
      const limit = resolveLimit({ parsed, max: MAX_CONTEXT_LIMIT, defaultValue: DEFAULT_CONTEXT_LIMIT });
      return limit.ok ? ok({ command: "context", limit: limit.value }) : limit;
    }
    case "show": {
      if (hasFlag(parsed, OPTION.raw) && parsed.json) {
        return err(conflictingOptionsError(OPTION.raw, OPTION.json));
      }
      const id = parsed.positionals[0];
      if (id === undefined) {
        return err(missingArgumentError("show"));
      }
      return ok({ command: "show", id, raw: hasFlag(parsed, OPTION.raw) });
    }
    case "list":
      return resolveListUsage(parsed);
    case "propose":
      return resolveProposeUsage(parsed);
    case "review":
      return resolveReviewUsage(parsed);
    case "approve":
    case "reject":
      return resolveActorUsage(parsed, command);
    default:
      return assertNever(command);
  }
}
