import { makeIssue, type CheckIssue } from "#core/check-report.ts";
import { ISSUE_CODES, type Relation, type Rule, type RuleId } from "#core/types.ts";

export interface RelationCheckInput {
  readonly relations: readonly Relation[];
  readonly sourceId: string;
  readonly file: string;
  readonly rulesById: ReadonlyMap<RuleId, Rule>;
}

export function checkRelationsAgainstRules({
  relations,
  sourceId,
  file,
  rulesById,
}: RelationCheckInput): readonly CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const relation of relations) {
    const targetRule = rulesById.get(relation.target);
    if (targetRule === undefined) {
      issues.push(
        makeIssue({
          code: ISSUE_CODES.brokenRelation,
          params: { target: relation.target, source: sourceId, type: relation.type },
          file,
        }),
      );
      continue;
    }
    if (targetRule.status === "deprecated") {
      issues.push(
        makeIssue({
          code: ISSUE_CODES.relationToDeprecated,
          params: { target: relation.target, source: sourceId, type: relation.type },
          file,
        }),
      );
    }
  }
  return issues;
}
