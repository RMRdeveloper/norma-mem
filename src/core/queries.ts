import { err, NormaError, ok, type Result } from "#core/result.ts";
import { parseRule } from "#core/rules.ts";
import { searchRules, type SearchHit, type SearchOptions } from "#core/search.ts";
import { loadSnapshot } from "#core/snapshot.ts";
import { listRuleFiles } from "#core/store.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, type Rule, type RuleStatus, type WorkspacePaths } from "#core/types.ts";

export type RuleStatusFilter = RuleStatus | "all";

export interface FindRuleResult {
  readonly rule: Rule;
  readonly raw: string;
}

export interface ListRulesInput {
  readonly status?: RuleStatusFilter | undefined;
  readonly limit?: number | undefined;
}

export interface ListRulesResult {
  readonly total: number;
  readonly rules: readonly Rule[];
}

function compareRuleIds(left: Rule, right: Rule): number {
  if (left.id < right.id) {
    return -1;
  }
  if (left.id > right.id) {
    return 1;
  }
  return 0;
}

export function searchWorkspace(
  paths: WorkspacePaths,
  query: string,
  options: SearchOptions = {},
): readonly SearchHit[] {
  return searchRules(loadSnapshot(paths).rules, query, options);
}

export function listRules(paths: WorkspacePaths, input: ListRulesInput = {}): ListRulesResult {
  const status = input.status ?? "active";
  const matching = loadSnapshot(paths)
    .rules.filter((rule) => status === "all" || rule.status === status)
    .toSorted(compareRuleIds);
  const rules = input.limit === undefined ? matching : matching.slice(0, Math.max(0, input.limit));
  return { total: matching.length, rules };
}

export function getRule(paths: WorkspacePaths, id: string): Result<FindRuleResult> {
  for (const file of listRuleFiles(paths)) {
    const parsed = parseRule(file.content);
    if (parsed.ok && parsed.value.id === id) {
      return ok({ rule: parsed.value, raw: file.content });
    }
  }
  return err(new NormaError(ERROR_CODES.ruleNotFound, { [ERROR_PARAM_KEYS.id]: id }));
}
