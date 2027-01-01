import { err, NormaError, ok, type Result } from "#core/result.ts";
import { parseRule } from "#core/rules.ts";
import { searchRules, type SearchHit, type SearchOptions } from "#core/search.ts";
import { loadReadableSnapshot } from "#core/snapshot.ts";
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
): Result<readonly SearchHit[]> {
  const snapshot = loadReadableSnapshot(paths);
  if (!snapshot.ok) {
    return snapshot;
  }
  return ok(searchRules(snapshot.value.rules, query, options));
}

export function listRules(paths: WorkspacePaths, input: ListRulesInput = {}): Result<ListRulesResult> {
  const snapshot = loadReadableSnapshot(paths);
  if (!snapshot.ok) {
    return snapshot;
  }
  const status = input.status ?? "active";
  const matching = snapshot.value.rules
    .filter((rule) => status === "all" || rule.status === status)
    .toSorted(compareRuleIds);
  const rules = input.limit === undefined ? matching : matching.slice(0, Math.max(0, input.limit));
  return ok({ total: matching.length, rules });
}

export function getRule(paths: WorkspacePaths, id: string): Result<FindRuleResult> {
  const snapshot = loadReadableSnapshot(paths);
  if (!snapshot.ok) {
    return snapshot;
  }
  const rule = snapshot.value.rules.find((candidate) => candidate.id === id);
  if (rule === undefined) {
    return err(new NormaError(ERROR_CODES.ruleNotFound, { [ERROR_PARAM_KEYS.id]: id }));
  }
  const rawFile = listRuleFiles(paths).find((file) => {
    const parsed = parseRule(file.content);
    return parsed.ok && parsed.value.id === id;
  });
  if (rawFile === undefined) {
    return err(new NormaError(ERROR_CODES.ruleNotFound, { [ERROR_PARAM_KEYS.id]: id }));
  }
  return ok({ rule, raw: rawFile.content });
}
