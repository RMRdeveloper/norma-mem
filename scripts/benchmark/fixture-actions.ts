import { environmentError } from "./errors.ts";
import type { CorpusRule, FixtureAction, FixtureProposalAction, LatencyRule, RuleRelation } from "./types.ts";

export interface FixtureCatalogs {
  readonly corpusById: ReadonlyMap<string, CorpusRule>;
  readonly latencyById: ReadonlyMap<string, LatencyRule>;
}

export interface ResolvedProposalFields {
  readonly ruleId: string;
  readonly title?: string;
  readonly body?: string;
  readonly owner?: string;
  readonly tags?: readonly string[];
  readonly scope?: readonly string[];
  readonly relations?: readonly RuleRelation[];
  readonly source?: string;
  readonly rationale?: string;
  readonly author: string;
}

export interface PreparedProposal {
  readonly args: readonly string[];
  readonly input?: string;
}

function corpusFields(rule: CorpusRule): Omit<ResolvedProposalFields, "author"> {
  const base = {
    ruleId: rule.id,
    title: rule.title,
    body: rule.body,
    owner: rule.owner,
    tags: rule.tags,
    scope: rule.scope,
    relations: rule.relations,
  };
  return rule.source === undefined ? base : { ...base, source: rule.source };
}

function latencyFields(rule: LatencyRule): Omit<ResolvedProposalFields, "author"> {
  const base = {
    ruleId: rule.id,
    title: rule.title,
    body: rule.body,
    owner: rule.owner,
    tags: rule.tags,
    scope: rule.scope,
  };
  return rule.source === undefined ? base : { ...base, source: rule.source };
}

function explicitFields(action: FixtureProposalAction, author: string): ResolvedProposalFields {
  if (action.rule_id === undefined) {
    throw environmentError("fixture_invalid_action", `Missing rule_id in fixture action ${action.ref}`);
  }
  return {
    ruleId: action.rule_id,
    author,
    ...(action.title === undefined ? {} : { title: action.title }),
    ...(action.body === undefined ? {} : { body: action.body }),
    ...(action.owner === undefined ? {} : { owner: action.owner }),
    ...(action.tags === undefined ? {} : { tags: action.tags }),
    ...(action.scope === undefined ? {} : { scope: action.scope }),
    ...(action.relations === undefined ? {} : { relations: action.relations }),
    ...(action.source === undefined ? {} : { source: action.source }),
    ...(action.rationale === undefined ? {} : { rationale: action.rationale }),
  };
}

export function buildProposalFields(action: FixtureProposalAction, catalogs: FixtureCatalogs): ResolvedProposalFields {
  const author = action.author ?? "Fixture Bot";
  if (action.from_corpus !== undefined) {
    const rule = catalogs.corpusById.get(action.from_corpus);
    if (rule === undefined) {
      throw environmentError(
        "fixture_unknown_corpus_rule",
        `Unknown corpus rule ${action.from_corpus} in action ${action.ref}`,
      );
    }
    const base = { ...corpusFields(rule), author };
    return action.rationale === undefined ? base : { ...base, rationale: action.rationale };
  }
  if (action.from_latency !== undefined) {
    const rule = catalogs.latencyById.get(action.from_latency);
    if (rule === undefined) {
      throw environmentError(
        "fixture_unknown_latency_rule",
        `Unknown latency rule ${action.from_latency} in action ${action.ref}`,
      );
    }
    const base = { ...latencyFields(rule), author };
    return action.rationale === undefined ? base : { ...base, rationale: action.rationale };
  }
  return explicitFields(action, author);
}

function appendRelations(args: string[], relations: readonly RuleRelation[] | undefined, allowClear: boolean): void {
  if (relations === undefined) {
    return;
  }
  if (relations.length === 0) {
    if (allowClear) {
      args.push("--clear-relations");
    }
    return;
  }
  for (const relation of relations) {
    args.push("--relation", `${relation.type}:${relation.target}`);
  }
}

function appendOptional(args: string[], flag: string, value: string | undefined): void {
  if (value !== undefined) {
    args.push(flag, value);
  }
}

function createArgs(action: FixtureProposalAction, fields: ResolvedProposalFields): string[] {
  const args = ["propose", "--kind", "create", "--id", fields.ruleId];
  appendOptional(args, "--title", fields.title);
  appendOptional(args, "--owner", fields.owner);
  if (fields.tags !== undefined && fields.tags.length > 0) {
    args.push("--tags", fields.tags.join(","));
  }
  if (fields.scope !== undefined && fields.scope.length > 0) {
    args.push("--scope", fields.scope.join(","));
  }
  appendRelations(args, fields.relations, false);
  appendOptional(args, "--source", fields.source);
  appendOptional(args, "--rationale", fields.rationale);
  args.push("--author", fields.author, "--body-file", "-");
  return args;
}

function updateArgs(action: FixtureProposalAction, fields: ResolvedProposalFields): string[] {
  const args = ["propose", "--kind", "update", "--id", fields.ruleId];
  appendOptional(args, "--title", fields.title);
  appendOptional(args, "--owner", fields.owner);
  if (fields.tags !== undefined) {
    args.push("--tags", fields.tags.join(","));
  }
  if (fields.scope !== undefined) {
    args.push("--scope", fields.scope.join(","));
  }
  appendRelations(args, fields.relations, true);
  appendOptional(args, "--source", fields.source);
  appendOptional(args, "--rationale", fields.rationale);
  args.push("--author", fields.author, "--body-file", "-");
  return args;
}

function deprecateArgs(action: FixtureProposalAction, fields: ResolvedProposalFields): string[] {
  const args = ["propose", "--kind", "deprecate", "--id", fields.ruleId];
  appendOptional(args, "--rationale", fields.rationale);
  args.push("--author", fields.author);
  if (fields.body !== undefined) {
    args.push("--body-file", "-");
  }
  return args;
}

export function proposalArgs(action: FixtureProposalAction, fields: ResolvedProposalFields): PreparedProposal {
  if (action.op === "propose_create") {
    const args = createArgs(action, fields);
    return fields.body === undefined ? { args } : { args, input: fields.body };
  }
  if (action.op === "propose_update") {
    const args = updateArgs(action, fields);
    return fields.body === undefined ? { args } : { args, input: fields.body };
  }
  const args = deprecateArgs(action, fields);
  return fields.body === undefined ? { args } : { args, input: fields.body };
}

export function parseProposalId(stdout: string): string {
  const match = /\bP-\d{4,}\b/u.exec(stdout);
  if (match === null) {
    throw environmentError(
      "fixture_proposal_id_unparsed",
      `Could not parse proposal id from output: ${stdout.slice(0, 120)}`,
    );
  }
  return match[0];
}

export function actionRuleId(action: FixtureProposalAction): string | undefined {
  return action.rule_id ?? action.from_corpus ?? action.from_latency;
}

export function isProposalAction(action: FixtureAction): action is FixtureProposalAction {
  return action.op === "propose_create" || action.op === "propose_update" || action.op === "propose_deprecate";
}
