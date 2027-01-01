import { sha256Hex } from "#core/ledger.ts";
import { CONFLICT_REASONS } from "#core/reasons.ts";
import { err, NormaError, type Result } from "#core/result.ts";
import { parseRule, ruleToMarkdown } from "#core/rule-document.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  VALIDATION_REASONS,
  type Proposal,
  type Relation,
  type Rule,
  type RuleId,
} from "#core/types.ts";
import { validationError } from "#core/validation.ts";

export interface BuildRuleFromProposalInput {
  readonly current: Rule | null;
  readonly proposal: Proposal;
  readonly approvedBy: string;
  readonly today: string;
  readonly existingRuleIds?: ReadonlySet<RuleId> | undefined;
}

interface BuildRuleInput {
  readonly approvedBy: string;
  readonly today: string;
  readonly existingRuleIds: ReadonlySet<RuleId> | undefined;
}

interface BuildCreatedRuleInput extends BuildRuleInput {
  readonly proposal: Proposal;
}

interface BuildUpdatedRuleInput extends BuildRuleInput {
  readonly current: Rule;
  readonly proposal: Proposal;
}

interface BuildDeprecatedRuleInput extends BuildRuleInput {
  readonly current: Rule;
}

interface MergedRuleFields {
  readonly title: string;
  readonly owner: string;
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly relations: readonly Relation[];
  readonly source: string | undefined;
  readonly body: string;
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function sameRelations(left: readonly Relation[], right: readonly Relation[]): boolean {
  return (
    left.length === right.length &&
    left.every((relation, index) => {
      const other = right[index];
      return other !== undefined && relation.type === other.type && relation.target === other.target;
    })
  );
}

function mergeUpdateFields(current: Rule, proposal: Proposal): MergedRuleFields {
  return {
    title: proposal.title,
    owner: proposal.owner ?? current.owner,
    tags: proposal.tags ?? current.tags,
    scope: proposal.scope ?? current.scope,
    relations: proposal.relations ?? current.relations,
    source: proposal.source ?? current.source,
    body: proposal.body,
  };
}

export function ruleSha256(rule: Rule): string {
  return sha256Hex(ruleToMarkdown(rule));
}

export function hasEffectiveChanges(current: Rule, proposal: Proposal): boolean {
  const merged = mergeUpdateFields(current, proposal);
  return (
    merged.title !== current.title ||
    merged.owner !== current.owner ||
    !sameStrings(merged.tags, current.tags) ||
    !sameStrings(merged.scope, current.scope) ||
    !sameRelations(merged.relations, current.relations) ||
    merged.source !== current.source ||
    merged.body !== current.body
  );
}

function ruleNotFoundError(proposal: Proposal): NormaError {
  return new NormaError(ERROR_CODES.ruleNotFound, { [ERROR_PARAM_KEYS.id]: proposal.rule_id });
}

function ruleNotActiveError(proposal: Proposal): NormaError {
  return validationError(VALIDATION_REASONS.ruleNotActive, {
    [ERROR_PARAM_KEYS.field]: "status",
    [ERROR_PARAM_KEYS.id]: proposal.rule_id,
  });
}

function parseCandidate(candidate: Rule, existingRuleIds: ReadonlySet<RuleId> | undefined): Result<Rule> {
  const options = existingRuleIds === undefined ? undefined : { existingRuleIds };
  return parseRule(ruleToMarkdown(candidate), options);
}

function buildCreatedRule({ proposal, approvedBy, today, existingRuleIds }: BuildCreatedRuleInput): Result<Rule> {
  const candidate: Rule = {
    id: proposal.rule_id,
    title: proposal.title,
    status: "active",
    version: 1,
    owner: proposal.owner ?? "",
    ...(proposal.source === undefined ? {} : { source: proposal.source }),
    tags: proposal.tags ?? [],
    scope: proposal.scope ?? [],
    relations: proposal.relations ?? [],
    updated_at: today,
    approved_by: approvedBy,
    body: proposal.body,
    extra: {},
  };
  return parseCandidate(candidate, existingRuleIds);
}

function buildUpdatedRule({
  current,
  proposal,
  approvedBy,
  today,
  existingRuleIds,
}: BuildUpdatedRuleInput): Result<Rule> {
  const merged = mergeUpdateFields(current, proposal);
  const candidate: Rule = {
    id: current.id,
    title: merged.title,
    status: "active",
    version: current.version + 1,
    owner: merged.owner,
    ...(merged.source === undefined ? {} : { source: merged.source }),
    tags: merged.tags,
    scope: merged.scope,
    relations: merged.relations,
    updated_at: today,
    approved_by: approvedBy,
    body: merged.body,
    extra: current.extra,
  };
  return parseCandidate(candidate, existingRuleIds);
}

function buildDeprecatedRule({ current, approvedBy, today, existingRuleIds }: BuildDeprecatedRuleInput): Result<Rule> {
  const candidate: Rule = {
    ...current,
    status: "deprecated",
    version: current.version + 1,
    updated_at: today,
    approved_by: approvedBy,
  };
  return parseCandidate(candidate, existingRuleIds);
}

export function buildRuleFromProposal({
  current,
  proposal,
  approvedBy,
  today,
  existingRuleIds,
}: BuildRuleFromProposalInput): Result<Rule> {
  const base: BuildRuleInput = { approvedBy, today, existingRuleIds };
  if (proposal.kind === "create") {
    if (current !== null) {
      return err(
        new NormaError(ERROR_CODES.idConflict, {
          [ERROR_PARAM_KEYS.id]: proposal.rule_id,
          [ERROR_PARAM_KEYS.reason]: CONFLICT_REASONS.ruleExists,
        }),
      );
    }
    return buildCreatedRule({ ...base, proposal });
  }
  if (current === null) {
    return err(ruleNotFoundError(proposal));
  }
  if (current.status !== "active") {
    return err(ruleNotActiveError(proposal));
  }
  if (proposal.kind === "update") {
    return buildUpdatedRule({ ...base, current, proposal });
  }
  return buildDeprecatedRule({ ...base, current });
}
