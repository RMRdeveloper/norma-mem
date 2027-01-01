import { normalizeBody, parseFrontmatter } from "#core/frontmatter.ts";
import { parseProposalId, parseRuleId } from "#core/ids.ts";
import {
  KNOWN_PROPOSAL_FIELDS,
  PROPOSAL_FIELDS,
  proposalFrontmatterSchema,
  type ProposalFields,
} from "#core/proposal-format.ts";
import { parseRelations, type RelationValidationOptions } from "#core/relations.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import {
  LIMITS,
  VALIDATION_REASONS,
  type Proposal,
  type ProposalId,
  type ProposalKind,
  type ProposalStatus,
  type Relation,
  type RuleId,
} from "#core/types.ts";
import {
  collectExtraFields,
  fieldError,
  isValidUtcTimestamp,
  normalizeLabels,
  optionalField,
  validateMaxLength,
  validateRequiredText,
  zodValidationError,
} from "#core/validation.ts";

const BODY_FIELD = "body";

interface ProposalIdentity {
  readonly id: ProposalId;
  readonly ruleId: RuleId;
  readonly kind: ProposalKind;
  readonly status: ProposalStatus;
  readonly title: string;
  readonly author: string;
  readonly createdAt: string;
  readonly owner: string | undefined;
}

interface ProposalLists {
  readonly tags: readonly string[] | undefined;
  readonly scope: readonly string[] | undefined;
  readonly relations: readonly Relation[] | undefined;
}

interface ProposalTexts {
  readonly source: string | undefined;
  readonly rationale: string | undefined;
  readonly decidedBy: string | undefined;
  readonly decidedAt: string | undefined;
  readonly decisionNote: string | undefined;
}

interface ProposalAssembly {
  readonly basics: ProposalIdentity;
  readonly lists: ProposalLists;
  readonly texts: ProposalTexts;
  readonly body: string;
  readonly extra: Readonly<Record<string, unknown>>;
}

function validateProposalBasics(fields: ProposalFields): Result<ProposalIdentity> {
  const idResult = parseProposalId(fields[PROPOSAL_FIELDS.id]);
  if (!idResult.ok) {
    return err(idResult.error);
  }
  const ruleIdResult = parseRuleId(fields[PROPOSAL_FIELDS.ruleId]);
  if (!ruleIdResult.ok) {
    return err(ruleIdResult.error);
  }
  const titleError = validateRequiredText(PROPOSAL_FIELDS.title, fields[PROPOSAL_FIELDS.title], LIMITS.maxTitleLength);
  if (titleError !== undefined) {
    return err(titleError);
  }
  const authorError = validateRequiredText(
    PROPOSAL_FIELDS.author,
    fields[PROPOSAL_FIELDS.author],
    LIMITS.maxAuthorLength,
  );
  if (authorError !== undefined) {
    return err(authorError);
  }
  const createdAt = fields[PROPOSAL_FIELDS.createdAt];
  if (!isValidUtcTimestamp(createdAt)) {
    return err(fieldError(PROPOSAL_FIELDS.createdAt, VALIDATION_REASONS.invalidTimestamp));
  }

  const kind = fields[PROPOSAL_FIELDS.kind];
  const owner = fields[PROPOSAL_FIELDS.owner];
  if (owner !== undefined) {
    const ownerError = validateRequiredText(PROPOSAL_FIELDS.owner, owner, LIMITS.maxOwnerLength);
    if (ownerError !== undefined) {
      return err(ownerError);
    }
  }
  if (kind === "create" && owner === undefined) {
    return err(fieldError(PROPOSAL_FIELDS.owner, VALIDATION_REASONS.empty));
  }
  return ok({
    id: idResult.value,
    ruleId: ruleIdResult.value,
    kind,
    status: fields[PROPOSAL_FIELDS.status],
    title: fields[PROPOSAL_FIELDS.title],
    author: fields[PROPOSAL_FIELDS.author],
    createdAt,
    owner,
  });
}

function validateProposalLists(
  fields: ProposalFields,
  data: Readonly<Record<string, unknown>>,
  ruleId: RuleId,
  options?: RelationValidationOptions,
): Result<ProposalLists> {
  let tags: readonly string[] | undefined;
  const rawTags = fields[PROPOSAL_FIELDS.tags];
  if (rawTags !== undefined) {
    const tagsResult = normalizeLabels(rawTags, PROPOSAL_FIELDS.tags, LIMITS.maxTags);
    if (!tagsResult.ok) {
      return err(tagsResult.error);
    }
    tags = tagsResult.value;
  }

  let scope: readonly string[] | undefined;
  const rawScope = fields[PROPOSAL_FIELDS.scope];
  if (rawScope !== undefined) {
    const scopeResult = normalizeLabels(rawScope, PROPOSAL_FIELDS.scope, LIMITS.maxScope);
    if (!scopeResult.ok) {
      return err(scopeResult.error);
    }
    scope = scopeResult.value;
  }

  let relations: readonly Relation[] | undefined;
  const rawRelations = data[PROPOSAL_FIELDS.relations];
  if (rawRelations !== undefined) {
    const relationsResult = parseRelations(rawRelations, ruleId, options);
    if (!relationsResult.ok) {
      return err(relationsResult.error);
    }
    relations = relationsResult.value;
  }
  return ok({ tags, scope, relations });
}

function validateProposalTexts(fields: ProposalFields): Result<ProposalTexts> {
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
  return ok({ source, rationale, decidedBy, decidedAt, decisionNote });
}

function validateDecisionState(status: ProposalStatus, texts: ProposalTexts): NormaError | undefined {
  if (status === "pending") {
    if (texts.decidedBy !== undefined) {
      return fieldError(PROPOSAL_FIELDS.decidedBy, VALIDATION_REASONS.invalidField);
    }
    if (texts.decidedAt !== undefined) {
      return fieldError(PROPOSAL_FIELDS.decidedAt, VALIDATION_REASONS.invalidField);
    }
    if (texts.decisionNote !== undefined) {
      return fieldError(PROPOSAL_FIELDS.decisionNote, VALIDATION_REASONS.invalidField);
    }
    return undefined;
  }
  if (texts.decidedBy === undefined) {
    return fieldError(PROPOSAL_FIELDS.decidedBy, VALIDATION_REASONS.empty);
  }
  if (texts.decidedAt === undefined) {
    return fieldError(PROPOSAL_FIELDS.decidedAt, VALIDATION_REASONS.empty);
  }
  return undefined;
}

function validateProposalBody(kind: ProposalKind, body: string): NormaError | undefined {
  if (body.length > LIMITS.maxBodyLength) {
    return fieldError(BODY_FIELD, VALIDATION_REASONS.tooLong);
  }
  if ((kind === "create" || kind === "update") && body.trim().length === 0) {
    return fieldError(BODY_FIELD, VALIDATION_REASONS.empty);
  }
  return undefined;
}

function assembleProposal({ basics, lists, texts, body, extra }: ProposalAssembly): Proposal {
  return {
    id: basics.id,
    kind: basics.kind,
    status: basics.status,
    rule_id: basics.ruleId,
    title: basics.title,
    author: basics.author,
    created_at: basics.createdAt,
    ...optionalField(PROPOSAL_FIELDS.owner, basics.owner),
    ...optionalField(PROPOSAL_FIELDS.tags, lists.tags),
    ...optionalField(PROPOSAL_FIELDS.scope, lists.scope),
    ...optionalField(PROPOSAL_FIELDS.relations, lists.relations),
    ...optionalField(PROPOSAL_FIELDS.source, texts.source),
    ...optionalField(PROPOSAL_FIELDS.rationale, texts.rationale),
    ...optionalField(PROPOSAL_FIELDS.decidedBy, texts.decidedBy),
    ...optionalField(PROPOSAL_FIELDS.decidedAt, texts.decidedAt),
    ...optionalField(PROPOSAL_FIELDS.decisionNote, texts.decisionNote),
    body,
    extra,
  };
}

export function parseProposal(markdown: string, options?: RelationValidationOptions): Result<Proposal> {
  const frontmatter = parseFrontmatter(markdown);
  if (!frontmatter.ok) {
    return err(frontmatter.error);
  }
  const { data, body } = frontmatter.value;
  const schemaResult = proposalFrontmatterSchema.safeParse(data);
  if (!schemaResult.success) {
    return err(zodValidationError(schemaResult.error.issues));
  }
  const fields = schemaResult.data;

  const basicsResult = validateProposalBasics(fields);
  if (!basicsResult.ok) {
    return err(basicsResult.error);
  }
  const basics = basicsResult.value;
  const listsResult = validateProposalLists(fields, data, basics.ruleId, options);
  if (!listsResult.ok) {
    return err(listsResult.error);
  }
  const textsResult = validateProposalTexts(fields);
  if (!textsResult.ok) {
    return err(textsResult.error);
  }
  const texts = textsResult.value;
  const decisionError = validateDecisionState(basics.status, texts);
  if (decisionError !== undefined) {
    return err(decisionError);
  }
  const normalizedBody = normalizeBody(body);
  const bodyError = validateProposalBody(basics.kind, normalizedBody);
  if (bodyError !== undefined) {
    return err(bodyError);
  }

  return ok(
    assembleProposal({
      basics,
      lists: listsResult.value,
      texts,
      body: normalizedBody,
      extra: collectExtraFields(data, KNOWN_PROPOSAL_FIELDS),
    }),
  );
}
