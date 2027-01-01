import { ruleRelativePath } from "#core/ids.ts";
import { buildSnippet, tokenMatchWeight, tokenize } from "#core/text.ts";
import type { Rule, RuleId } from "#core/types.ts";

export const DEFAULT_SEARCH_LIMIT = 5;

export const SEARCH_FIELD_WEIGHTS = {
  title: 4,
  tags: 3.5,
  id: 3,
  scope: 2.5,
  body: 1,
} as const;

export const COVERAGE_BASE = 0.4;
export const COVERAGE_TOKEN_WEIGHT = 0.6;

export interface SearchOptions {
  readonly limit?: number | undefined;
  readonly includeDeprecated?: boolean | undefined;
}

export interface SearchHit {
  readonly rule: Rule;
  readonly score: number;
  readonly snippet: string;
  readonly path: string;
}

interface FieldIndex {
  readonly weight: number;
  readonly termFrequencies: ReadonlyMap<string, number>;
}

interface IndexedRule {
  readonly rule: Rule;
  readonly fields: readonly FieldIndex[];
}

interface FieldDefinition {
  readonly weight: number;
  readonly extractTokens: (rule: Rule) => readonly string[];
}

const FIELD_DEFINITIONS: readonly FieldDefinition[] = [
  { weight: SEARCH_FIELD_WEIGHTS.title, extractTokens: (rule) => tokenize(rule.title) },
  { weight: SEARCH_FIELD_WEIGHTS.tags, extractTokens: (rule) => tokenize(rule.tags.join(" ")) },
  { weight: SEARCH_FIELD_WEIGHTS.id, extractTokens: (rule) => tokenize(rule.id) },
  { weight: SEARCH_FIELD_WEIGHTS.scope, extractTokens: (rule) => tokenize(rule.scope.join(" ")) },
  { weight: SEARCH_FIELD_WEIGHTS.body, extractTokens: (rule) => tokenize(rule.body) },
];

function countTerms(tokens: readonly string[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

function indexRule(rule: Rule): IndexedRule {
  return {
    rule,
    fields: FIELD_DEFINITIONS.map((definition) => ({
      weight: definition.weight,
      termFrequencies: countTerms(definition.extractTokens(rule)),
    })),
  };
}

interface FieldMatch {
  readonly matchWeight: number;
  readonly termFrequency: number;
}

function matchField(queryToken: string, field: FieldIndex): FieldMatch | undefined {
  let matchWeight = 0;
  let termFrequency = 0;
  for (const [documentToken, frequency] of field.termFrequencies) {
    const weight = tokenMatchWeight(queryToken, documentToken);
    if (weight === 0) {
      continue;
    }
    termFrequency += frequency;
    if (weight > matchWeight) {
      matchWeight = weight;
    }
  }
  if (matchWeight === 0) {
    return undefined;
  }
  return { matchWeight, termFrequency };
}

function saturatedFrequency(termFrequency: number): number {
  return 1 + Math.log(termFrequency);
}

function scoreQueryToken(queryToken: string, fields: readonly FieldIndex[]): number | undefined {
  let weightedContribution = 0;
  let matched = false;
  for (const field of fields) {
    const match = matchField(queryToken, field);
    if (match === undefined) {
      continue;
    }
    matched = true;
    weightedContribution += field.weight * match.matchWeight * saturatedFrequency(match.termFrequency);
  }
  return matched ? weightedContribution : undefined;
}

function coverageMultiplier(foundTokens: number, totalTokens: number): number {
  return COVERAGE_BASE + COVERAGE_TOKEN_WEIGHT * (foundTokens / totalTokens);
}

function scoreRule(indexedRule: IndexedRule, queryTokens: readonly string[]): number | undefined {
  let weightedSum = 0;
  let foundTokens = 0;
  for (const queryToken of queryTokens) {
    const contribution = scoreQueryToken(queryToken, indexedRule.fields);
    if (contribution === undefined) {
      continue;
    }
    weightedSum += contribution;
    foundTokens += 1;
  }
  if (foundTokens === 0) {
    return undefined;
  }
  return weightedSum * coverageMultiplier(foundTokens, queryTokens.length);
}

function compareRuleIds(left: RuleId, right: RuleId): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function compareHits(left: SearchHit, right: SearchHit): number {
  if (left.score !== right.score) {
    return right.score - left.score;
  }
  return compareRuleIds(left.rule.id, right.rule.id);
}

function distinctTokens(tokens: readonly string[]): readonly string[] {
  return [...new Set(tokens)];
}

function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined) {
    return DEFAULT_SEARCH_LIMIT;
  }
  if (!Number.isFinite(limit)) {
    return 0;
  }
  return Math.max(0, Math.trunc(limit));
}

function isEligible(rule: Rule, includeDeprecated: boolean): boolean {
  return includeDeprecated || rule.status !== "deprecated";
}

interface SearchHitInput {
  readonly rule: Rule;
  readonly score: number;
  readonly queryTokens: readonly string[];
}

function buildSearchHit({ rule, score, queryTokens }: SearchHitInput): SearchHit {
  return {
    rule,
    score,
    snippet: buildSnippet(rule.body, queryTokens),
    path: ruleRelativePath(rule.id),
  };
}

export function searchRules(rules: readonly Rule[], query: string, options: SearchOptions = {}): readonly SearchHit[] {
  const limit = normalizeLimit(options.limit);
  if (limit === 0) {
    return [];
  }
  const queryTokens = distinctTokens(tokenize(query));
  if (queryTokens.length === 0) {
    return [];
  }
  const includeDeprecated = options.includeDeprecated ?? false;
  const hits: SearchHit[] = [];
  for (const rule of rules) {
    if (!isEligible(rule, includeDeprecated)) {
      continue;
    }
    const score = scoreRule(indexRule(rule), queryTokens);
    if (score === undefined) {
      continue;
    }
    hits.push(buildSearchHit({ rule, score, queryTokens }));
  }
  return hits.toSorted(compareHits).slice(0, limit);
}
