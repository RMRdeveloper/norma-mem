import { z } from "zod";

import { normalizeBody, parseFrontmatter, serializeFrontmatter } from "#core/frontmatter.ts";
import { parseRuleId } from "#core/ids.ts";
import { parseRelations, serializeRelations, type RelationValidationOptions } from "#core/relations.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import {
  LIMITS,
  RULE_STATUSES,
  VALIDATION_REASONS,
  type Relation,
  type Rule,
  type RuleId,
  type RuleStatus,
} from "#core/types.ts";
import {
  collectExtraFields,
  fieldError,
  isValidIsoDate,
  normalizeLabels,
  optionalField,
  validateMaxLength,
  validateRequiredText,
  withExtraFields,
  zodValidationError,
} from "#core/validation.ts";

const BODY_FIELD = "body";

const RULE_FIELDS = {
  id: "id",
  title: "title",
  status: "status",
  version: "version",
  owner: "owner",
  source: "source",
  tags: "tags",
  scope: "scope",
  relations: "relations",
  updatedAt: "updated_at",
  approvedBy: "approved_by",
} as const;

const KNOWN_RULE_FIELDS: ReadonlySet<string> = new Set(Object.values(RULE_FIELDS));

const ruleFrontmatterSchema = z.looseObject({
  [RULE_FIELDS.id]: z.string(),
  [RULE_FIELDS.title]: z.string(),
  [RULE_FIELDS.status]: z.enum(RULE_STATUSES),
  [RULE_FIELDS.version]: z.number().int(),
  [RULE_FIELDS.owner]: z.string(),
  [RULE_FIELDS.source]: z.string().optional(),
  [RULE_FIELDS.tags]: z.array(z.string()),
  [RULE_FIELDS.scope]: z.array(z.string()),
  [RULE_FIELDS.updatedAt]: z.string(),
  [RULE_FIELDS.approvedBy]: z.string(),
});

type RuleFields = z.infer<typeof ruleFrontmatterSchema>;

interface RuleLists {
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly relations: readonly Relation[];
}

function validateRuleTextFields(fields: RuleFields): Result<true> {
  const titleError = validateRequiredText(RULE_FIELDS.title, fields[RULE_FIELDS.title], LIMITS.maxTitleLength);
  if (titleError !== undefined) {
    return err(titleError);
  }
  if (fields[RULE_FIELDS.version] < 1) {
    return err(fieldError(RULE_FIELDS.version, VALIDATION_REASONS.invalidField));
  }
  const ownerError = validateRequiredText(RULE_FIELDS.owner, fields[RULE_FIELDS.owner], LIMITS.maxOwnerLength);
  if (ownerError !== undefined) {
    return err(ownerError);
  }
  const source = fields[RULE_FIELDS.source];
  if (source !== undefined) {
    const sourceError = validateMaxLength(RULE_FIELDS.source, source, LIMITS.maxSourceLength);
    if (sourceError !== undefined) {
      return err(sourceError);
    }
  }
  const updatedAt = fields[RULE_FIELDS.updatedAt];
  if (!isValidIsoDate(updatedAt)) {
    return err(fieldError(RULE_FIELDS.updatedAt, VALIDATION_REASONS.invalidDate));
  }
  const approvedByError = validateRequiredText(
    RULE_FIELDS.approvedBy,
    fields[RULE_FIELDS.approvedBy],
    LIMITS.maxApprovedByLength,
  );
  if (approvedByError !== undefined) {
    return err(approvedByError);
  }
  return ok(true);
}

function validateRuleLists(
  fields: RuleFields,
  data: Readonly<Record<string, unknown>>,
  id: RuleId,
  options?: RelationValidationOptions,
): Result<RuleLists> {
  const tagsResult = normalizeLabels(fields[RULE_FIELDS.tags], RULE_FIELDS.tags, LIMITS.maxTags);
  if (!tagsResult.ok) {
    return err(tagsResult.error);
  }
  const scopeResult = normalizeLabels(fields[RULE_FIELDS.scope], RULE_FIELDS.scope, LIMITS.maxScope);
  if (!scopeResult.ok) {
    return err(scopeResult.error);
  }
  const relationsResult = parseRelations(data[RULE_FIELDS.relations], id, options);
  if (!relationsResult.ok) {
    return err(relationsResult.error);
  }
  return ok({
    tags: tagsResult.value,
    scope: scopeResult.value,
    relations: relationsResult.value,
  });
}

function validateRuleBody(status: RuleStatus, body: string): NormaError | undefined {
  if (body.length > LIMITS.maxBodyLength) {
    return fieldError(BODY_FIELD, VALIDATION_REASONS.tooLong);
  }
  if (status === "active" && body.trim().length === 0) {
    return fieldError(BODY_FIELD, VALIDATION_REASONS.empty);
  }
  return undefined;
}

export function parseRule(markdown: string, options?: RelationValidationOptions): Result<Rule> {
  const frontmatter = parseFrontmatter(markdown);
  if (!frontmatter.ok) {
    return err(frontmatter.error);
  }
  const { data, body } = frontmatter.value;
  const schemaResult = ruleFrontmatterSchema.safeParse(data);
  if (!schemaResult.success) {
    return err(zodValidationError(schemaResult.error.issues));
  }
  const fields = schemaResult.data;

  const idResult = parseRuleId(fields[RULE_FIELDS.id]);
  if (!idResult.ok) {
    return err(idResult.error);
  }
  const id = idResult.value;
  const textResult = validateRuleTextFields(fields);
  if (!textResult.ok) {
    return err(textResult.error);
  }
  const listsResult = validateRuleLists(fields, data, id, options);
  if (!listsResult.ok) {
    return err(listsResult.error);
  }
  const normalizedBody = normalizeBody(body);
  const bodyError = validateRuleBody(fields[RULE_FIELDS.status], normalizedBody);
  if (bodyError !== undefined) {
    return err(bodyError);
  }

  const source = fields[RULE_FIELDS.source];
  const rule: Rule = {
    id,
    title: fields[RULE_FIELDS.title],
    status: fields[RULE_FIELDS.status],
    version: fields[RULE_FIELDS.version],
    owner: fields[RULE_FIELDS.owner],
    ...optionalField(RULE_FIELDS.source, source),
    tags: listsResult.value.tags,
    scope: listsResult.value.scope,
    relations: listsResult.value.relations,
    updated_at: fields[RULE_FIELDS.updatedAt],
    approved_by: fields[RULE_FIELDS.approvedBy],
    body: normalizedBody,
    extra: collectExtraFields(data, KNOWN_RULE_FIELDS),
  };
  return ok(rule);
}

export function ruleToMarkdown(rule: Rule): string {
  const frontmatter: Record<string, unknown> = {
    [RULE_FIELDS.id]: rule.id,
    [RULE_FIELDS.title]: rule.title,
    [RULE_FIELDS.status]: rule.status,
    [RULE_FIELDS.version]: rule.version,
    [RULE_FIELDS.owner]: rule.owner,
    ...optionalField(RULE_FIELDS.source, rule.source),
    [RULE_FIELDS.tags]: [...rule.tags],
    [RULE_FIELDS.scope]: [...rule.scope],
    ...optionalField(RULE_FIELDS.relations, rule.relations.length > 0 ? serializeRelations(rule.relations) : undefined),
    [RULE_FIELDS.updatedAt]: rule.updated_at,
    [RULE_FIELDS.approvedBy]: rule.approved_by,
  };
  return serializeFrontmatter(withExtraFields(frontmatter, rule.extra, KNOWN_RULE_FIELDS), rule.body);
}
