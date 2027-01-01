import { parseRuleId } from "#core/ids.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  LIMITS,
  RELATION_TYPES,
  VALIDATION_REASONS,
  type Relation,
  type RelationType,
  type RuleId,
} from "#core/types.ts";
import { describeScalar, isRecord, relationError } from "#core/validation.ts";

const RELATION_FIELDS = {
  type: "type",
  target: "target",
} as const;

export interface RelationValidationOptions {
  readonly existingRuleIds?: ReadonlySet<RuleId>;
}

function isRelationType(value: string): value is RelationType {
  return RELATION_TYPES.some((type) => type === value);
}

function parseRelationItem(entry: unknown, ownerId: RuleId): Result<Relation> {
  if (!isRecord(entry)) {
    return err(relationError(VALIDATION_REASONS.invalidRelationItem));
  }
  const keys = Object.keys(entry);
  if (
    keys.length !== 2 ||
    !Object.hasOwn(entry, RELATION_FIELDS.type) ||
    !Object.hasOwn(entry, RELATION_FIELDS.target)
  ) {
    return err(relationError(VALIDATION_REASONS.invalidRelationItem));
  }

  const typeValue = entry[RELATION_FIELDS.type];
  if (typeof typeValue !== "string" || !isRelationType(typeValue)) {
    return err(
      relationError(VALIDATION_REASONS.unsupportedRelationType, {
        [ERROR_PARAM_KEYS.value]: describeScalar(typeValue),
      }),
    );
  }

  const targetValue = entry[RELATION_FIELDS.target];
  if (typeof targetValue !== "string") {
    return err(
      relationError(VALIDATION_REASONS.invalidRelationTarget, {
        [ERROR_PARAM_KEYS.target]: describeScalar(targetValue),
      }),
    );
  }
  const targetResult = parseRuleId(targetValue);
  if (!targetResult.ok) {
    return err(relationError(VALIDATION_REASONS.invalidRelationTarget, { [ERROR_PARAM_KEYS.target]: targetValue }));
  }

  const target = targetResult.value;
  if (target === ownerId) {
    return err(new NormaError(ERROR_CODES.selfReferencingRelation, { [ERROR_PARAM_KEYS.target]: target }));
  }
  return ok({ type: typeValue, target });
}

export function parseRelations(
  raw: unknown,
  ownerId: RuleId,
  options?: RelationValidationOptions,
): Result<readonly Relation[]> {
  if (raw === undefined) {
    return ok([]);
  }
  if (!Array.isArray(raw)) {
    return err(relationError(VALIDATION_REASONS.relationsNotList));
  }
  if (raw.length > LIMITS.maxRelations) {
    return err(relationError(VALIDATION_REASONS.tooManyRelations));
  }

  const relations: Relation[] = [];
  const seenPairs = new Set<string>();
  for (const entry of raw) {
    const itemResult = parseRelationItem(entry, ownerId);
    if (!itemResult.ok) {
      return err(itemResult.error);
    }
    const relation = itemResult.value;
    const pairKey = `${relation.type}:${relation.target}`;
    if (seenPairs.has(pairKey)) {
      return err(new NormaError(ERROR_CODES.duplicateRelation, { [ERROR_PARAM_KEYS.target]: relation.target }));
    }
    if (options?.existingRuleIds !== undefined && !options.existingRuleIds.has(relation.target)) {
      return err(new NormaError(ERROR_CODES.brokenRelation, { [ERROR_PARAM_KEYS.target]: relation.target }));
    }
    seenPairs.add(pairKey);
    relations.push(relation);
  }

  return ok(relations);
}

export function validateRelationTargets(
  relations: readonly Relation[],
  existingRuleIds: ReadonlySet<RuleId>,
): Result<true> {
  for (const relation of relations) {
    if (!existingRuleIds.has(relation.target)) {
      return err(new NormaError(ERROR_CODES.brokenRelation, { [ERROR_PARAM_KEYS.target]: relation.target }));
    }
  }
  return ok(true);
}

export function serializeRelations(relations: readonly Relation[]): readonly Readonly<Record<string, string>>[] {
  return relations.map((relation) => ({
    [RELATION_FIELDS.type]: relation.type,
    [RELATION_FIELDS.target]: relation.target,
  }));
}
