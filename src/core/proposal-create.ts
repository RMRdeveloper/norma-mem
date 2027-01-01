import { DEFAULT_AUTHOR } from "#core/author.ts";
import { defaultDeps, type Deps } from "#core/deps.ts";
import { parseRuleId } from "#core/ids.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { proposalToMarkdown } from "#core/proposal-format.ts";
import type { CreateProposalInput, RelationInput } from "#core/proposals-types.ts";
import { CONFLICT_REASONS } from "#core/reasons.ts";
import { parseRelations } from "#core/relations.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { hasEffectiveChanges, ruleSha256 } from "#core/rule-build.ts";
import { loadReadableSnapshot } from "#core/snapshot.ts";
import { createProposalExclusive, ruleFileExists } from "#core/store.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  PROPOSAL_KINDS,
  VALIDATION_REASONS,
  type Proposal,
  type ProposalKind,
  type Relation,
  type Rule,
  type RuleId,
  type WorkspacePaths,
} from "#core/types.ts";
import { fieldError, validationError } from "#core/validation.ts";

interface CandidateContext {
  readonly input: CreateProposalInput;
  readonly kind: ProposalKind;
  readonly ruleId: RuleId;
  readonly paths: WorkspacePaths;
  readonly deps: Deps;
}

interface PreparedFields {
  readonly current: Rule | null;
  readonly relations: readonly Relation[] | undefined;
}

interface CreateConflictInput {
  readonly paths: WorkspacePaths;
  readonly ruleId: RuleId;
  readonly rules: readonly Rule[];
  readonly proposals: readonly Proposal[];
}

interface ProposedRelationsInput {
  readonly relations: readonly RelationInput[];
  readonly ruleId: RuleId;
  readonly rules: readonly Rule[];
}

function isProposalKind(value: string): value is ProposalKind {
  return PROPOSAL_KINDS.some((kind) => kind === value);
}

function parseKind(raw: string): Result<ProposalKind> {
  if (!isProposalKind(raw)) {
    return err(fieldError("kind", VALIDATION_REASONS.invalidField));
  }
  return ok(raw);
}

function findCreateConflict({ paths, ruleId, rules, proposals }: CreateConflictInput): NormaError | undefined {
  if (rules.some((rule) => rule.id === ruleId) || ruleFileExists(paths, ruleId)) {
    return new NormaError(ERROR_CODES.idConflict, {
      [ERROR_PARAM_KEYS.id]: ruleId,
      [ERROR_PARAM_KEYS.reason]: CONFLICT_REASONS.ruleExists,
    });
  }
  const pendingDuplicate = proposals.some(
    (proposal) => proposal.kind === "create" && proposal.status === "pending" && proposal.rule_id === ruleId,
  );
  if (pendingDuplicate) {
    return new NormaError(ERROR_CODES.idConflict, {
      [ERROR_PARAM_KEYS.id]: ruleId,
      [ERROR_PARAM_KEYS.reason]: CONFLICT_REASONS.pendingDuplicate,
    });
  }
  return undefined;
}

function parseProposedRelations({ relations, ruleId, rules }: ProposedRelationsInput): Result<readonly Relation[]> {
  const existingRuleIds = new Set(rules.map((rule) => rule.id));
  return parseRelations(relations, ruleId, { existingRuleIds });
}

function requireActiveRule(rules: readonly Rule[], ruleId: RuleId): Result<Rule> {
  const current = rules.find((rule) => rule.id === ruleId);
  if (current === undefined) {
    return err(
      validationError(VALIDATION_REASONS.ruleNotFound, {
        [ERROR_PARAM_KEYS.field]: "rule_id",
        [ERROR_PARAM_KEYS.id]: ruleId,
      }),
    );
  }
  if (current.status !== "active") {
    return err(
      validationError(VALIDATION_REASONS.ruleNotActive, {
        [ERROR_PARAM_KEYS.field]: "status",
        [ERROR_PARAM_KEYS.id]: ruleId,
      }),
    );
  }
  return ok(current);
}

function prepareTarget(ctx: CandidateContext): Result<PreparedFields> {
  const snapshotResult = loadReadableSnapshot(ctx.paths);
  if (!snapshotResult.ok) {
    return snapshotResult;
  }
  const snapshot = snapshotResult.value;
  let current: Rule | null = null;
  if (ctx.kind === "create") {
    const conflict = findCreateConflict({
      paths: ctx.paths,
      ruleId: ctx.ruleId,
      rules: snapshot.rules,
      proposals: snapshot.proposals,
    });
    if (conflict !== undefined) {
      return err(conflict);
    }
  } else {
    const target = requireActiveRule(snapshot.rules, ctx.ruleId);
    if (!target.ok) {
      return target;
    }
    current = target.value;
  }
  if (ctx.input.relations === undefined) {
    return ok({ current, relations: undefined });
  }
  const relations = parseProposedRelations({
    relations: ctx.input.relations,
    ruleId: ctx.ruleId,
    rules: snapshot.rules,
  });
  if (!relations.ok) {
    return relations;
  }
  return ok({ current, relations: relations.value });
}

function buildCandidate(ctx: CandidateContext, prepared: PreparedFields): Proposal {
  const { input, kind, ruleId, paths, deps } = ctx;
  const title = input.title === undefined && prepared.current !== null ? prepared.current.title : (input.title ?? "");
  const tags = kind === "create" ? (input.tags ?? []) : input.tags;
  const scope = kind === "create" ? (input.scope ?? []) : input.scope;
  const author = input.author === undefined ? DEFAULT_AUTHOR : input.author;
  return {
    id: deps.nextProposalId(paths),
    kind,
    status: "pending",
    rule_id: ruleId,
    title,
    author,
    created_at: deps.nowIso(),
    ...(input.owner === undefined ? {} : { owner: input.owner }),
    ...(tags === undefined ? {} : { tags: [...tags] }),
    ...(scope === undefined ? {} : { scope: [...scope] }),
    ...(prepared.relations === undefined ? {} : { relations: prepared.relations }),
    ...(input.source === undefined ? {} : { source: input.source }),
    ...(input.rationale === undefined ? {} : { rationale: input.rationale }),
    ...(prepared.current === null
      ? {}
      : { base_version: prepared.current.version, base_sha256: ruleSha256(prepared.current) }),
    body: input.body ?? "",
    extra: {},
  };
}

function validateCandidate(candidate: Proposal, prepared: PreparedFields): Result<Proposal> {
  const parsed = parseProposal(proposalToMarkdown(candidate));
  if (!parsed.ok) {
    return parsed;
  }
  if (
    candidate.kind === "update" &&
    (prepared.current === null || !hasEffectiveChanges(prepared.current, parsed.value))
  ) {
    return err(validationError(VALIDATION_REASONS.noChanges));
  }
  return parsed;
}

export function createProposal(
  paths: WorkspacePaths,
  input: CreateProposalInput,
  deps: Deps = defaultDeps,
): Result<Proposal> {
  const kindResult = parseKind(input.kind);
  if (!kindResult.ok) {
    return kindResult;
  }
  const ruleIdResult = parseRuleId(input.ruleId);
  if (!ruleIdResult.ok) {
    return ruleIdResult;
  }
  const ctx: CandidateContext = { input, kind: kindResult.value, ruleId: ruleIdResult.value, paths, deps };
  const prepared = prepareTarget(ctx);
  if (!prepared.ok) {
    return prepared;
  }
  const validated = validateCandidate(buildCandidate(ctx, prepared.value), prepared.value);
  if (!validated.ok) {
    return validated;
  }
  const written = createProposalExclusive(paths, validated.value.id, proposalToMarkdown(validated.value));
  if (!written.ok) {
    return err(written.error);
  }
  return ok(validated.value);
}
