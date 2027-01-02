import { benchmarkDataRelativePath, loadLexicalSpec, loadQueries } from "./data.ts";
import { buildStopwordSet, specConstants, tokenize, tokenMatchWeight } from "./lint-lexical.ts";
import type { CorpusRule, LatencyRule, SearchQuery } from "./types.ts";
import { validateCrossLanguage } from "./validate-cross.ts";
import { validateQueryMirrorPairs } from "./validate-query-pairs.ts";
import { addError, containsProposalIdLiteral, type MutableValidation } from "./validation-types.ts";

const QUERIES_FILE = benchmarkDataRelativePath("search", "queries.json");
const QUERY_TYPES = ["literal", "paraphrase", "ambiguous", "no_answer"] as const;
const EXPECTED_TYPE_COUNTS = {
  literal: { dev: 5, holdout: 5 },
  paraphrase: { dev: 6, holdout: 6 },
  ambiguous: { dev: 4, holdout: 4 },
  no_answer: { dev: 5, holdout: 5 },
} as const;

interface DocMaps {
  readonly corpus30: ReadonlyMap<string, ReadonlySet<string>>;
  readonly corpus100: ReadonlyMap<string, ReadonlySet<string>>;
}

function analyzer() {
  const spec = loadLexicalSpec();
  return { stopwords: buildStopwordSet(spec), constants: specConstants(spec) };
}

function ruleDocTokens(rule: CorpusRule | LatencyRule): ReadonlySet<string> {
  const { stopwords, constants } = analyzer();
  const tokens = new Set<string>();
  for (const field of [rule.id, rule.title, ...rule.tags, ...rule.scope, rule.body]) {
    for (const token of tokenize(field, stopwords, constants)) {
      tokens.add(token);
    }
  }
  return tokens;
}

export function buildDocTokenMaps(corpus: readonly CorpusRule[], latency: readonly LatencyRule[]): DocMaps {
  const corpus30 = new Map<string, ReadonlySet<string>>();
  for (const rule of corpus) {
    corpus30.set(rule.id, ruleDocTokens(rule));
  }
  const corpus100 = new Map(corpus30);
  for (const rule of latency) {
    corpus100.set(rule.id, ruleDocTokens(rule));
  }
  return { corpus30, corpus100 };
}

function matchesAnyExpected(query: SearchQuery, docTokens: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  const { stopwords, constants } = analyzer();
  const tokens = tokenize(query.query, stopwords, constants);
  for (const expectedId of query.expected_ids) {
    const document = docTokens.get(expectedId);
    if (document === undefined) {
      continue;
    }
    for (const queryToken of tokens) {
      if ([...document].some((documentToken) => tokenMatchWeight(queryToken, documentToken, constants) > 0)) {
        return true;
      }
    }
  }
  return false;
}

interface Overlap {
  readonly ruleId: string;
  readonly queryToken: string;
  readonly documentToken: string;
  readonly weight: number;
}

function findOverlaps(tokens: readonly string[], map: ReadonlyMap<string, ReadonlySet<string>>): readonly Overlap[] {
  const { constants } = analyzer();
  const overlaps: Overlap[] = [];
  for (const [ruleId, documentTokens] of map) {
    for (const queryToken of tokens) {
      for (const documentToken of documentTokens) {
        const weight = tokenMatchWeight(queryToken, documentToken, constants);
        if (weight > 0) {
          overlaps.push({ ruleId, queryToken, documentToken, weight });
        }
      }
    }
  }
  return overlaps;
}

export function checkNoAnswerOverlap(input: {
  readonly query: SearchQuery;
  readonly tokens: readonly string[];
  readonly maps: DocMaps;
  readonly errors: MutableValidation;
}): void {
  if (input.tokens.length === 0) {
    addError(input.errors, QUERIES_FILE, input.query.id, "no_answer query must have at least one analyzed token");
    return;
  }
  for (const [label, map] of [
    ["corpus30", input.maps.corpus30],
    ["corpus100", input.maps.corpus100],
  ] as const) {
    for (const overlap of findOverlaps(input.tokens, map)) {
      addError(
        input.errors,
        QUERIES_FILE,
        input.query.id,
        `no_answer overlaps ${label} rule ${overlap.ruleId} (${overlap.queryToken}~${overlap.documentToken}, weight ${String(overlap.weight)})`,
      );
    }
  }
}

function checkAmbiguousMatches(query: SearchQuery, docMaps: DocMaps, errors: MutableValidation): void {
  const { stopwords, constants } = analyzer();
  const tokens = tokenize(query.query, stopwords, constants);
  for (const expectedId of query.expected_ids) {
    const document = docMaps.corpus30.get(expectedId);
    if (document === undefined) {
      continue;
    }
    const matched = tokens.some((queryToken) =>
      [...document].some((documentToken) => tokenMatchWeight(queryToken, documentToken, constants) > 0),
    );
    if (!matched) {
      addError(errors, QUERIES_FILE, query.id, `ambiguous expected rule ${expectedId} has no lexical match`);
    }
  }
}

function validateExpectedIdList(input: {
  readonly query: SearchQuery;
  readonly corpusById: ReadonlyMap<string, CorpusRule>;
  readonly errors: MutableValidation;
}): void {
  const { query, errors } = input;
  if (query.expected_ids.some((id, index) => query.expected_ids.indexOf(id) !== index)) {
    addError(errors, QUERIES_FILE, query.id, "expected_ids must not contain duplicates");
  }
  if (query.type === "no_answer") {
    if (query.expected_ids.length > 0) {
      addError(errors, QUERIES_FILE, query.id, "no_answer requires empty expected_ids");
    }
    return;
  }
  const bounds = query.type === "ambiguous" ? [2, 4] : [1, 2];
  if (query.expected_ids.length < (bounds[0] ?? 0) || query.expected_ids.length > (bounds[1] ?? 0)) {
    addError(
      errors,
      QUERIES_FILE,
      query.id,
      `${query.type} expected_ids count must be between ${String(bounds[0])} and ${String(bounds[1])}`,
    );
  }
  for (const expectedId of query.expected_ids) {
    const rule = input.corpusById.get(expectedId);
    if (rule === undefined) {
      addError(errors, QUERIES_FILE, query.id, `unknown expected rule ${expectedId}`);
    } else if (rule.locale !== query.locale) {
      addError(errors, QUERIES_FILE, query.id, `expected rule ${expectedId} is not in query locale`);
    }
  }
}

function validateExpectedIds(input: {
  readonly query: SearchQuery;
  readonly corpusById: ReadonlyMap<string, CorpusRule>;
  readonly docMaps: DocMaps;
  readonly errors: MutableValidation;
}): void {
  validateExpectedIdList({ query: input.query, corpusById: input.corpusById, errors: input.errors });
  if (input.query.type === "no_answer") {
    checkNoAnswerOverlap({
      query: input.query,
      tokens: tokenize(input.query.query, analyzer().stopwords, analyzer().constants),
      maps: input.docMaps,
      errors: input.errors,
    });
    return;
  }
  if (!matchesAnyExpected(input.query, input.docMaps.corpus30)) {
    addError(input.errors, QUERIES_FILE, input.query.id, "expected rules have no lexical match with the query");
  }
  if (input.query.type === "ambiguous") {
    checkAmbiguousMatches(input.query, input.docMaps, input.errors);
  }
}

function validateQueryShape(
  query: SearchQuery,
  seen: Set<string>,
  counts: Record<string, number>,
  errors: MutableValidation,
): void {
  if (seen.has(query.id)) {
    addError(errors, QUERIES_FILE, query.id, "duplicate query id");
  }
  seen.add(query.id);
  if (!/^Q-(ES|EN)-\d{3}$/u.test(query.id)) {
    addError(errors, QUERIES_FILE, query.id, "invalid query id format");
  }
  if (query.locale !== "es" && query.locale !== "en-US") {
    addError(errors, QUERIES_FILE, query.id, "invalid locale");
  }
  if (!QUERY_TYPES.includes(query.type)) {
    addError(errors, QUERIES_FILE, query.id, `invalid type ${String(query.type)}`);
  }
  if (query.split !== "dev" && query.split !== "holdout") {
    addError(errors, QUERIES_FILE, query.id, "invalid split");
  }
  const key = `${query.locale}:${query.type}:${query.split}`;
  counts[key] = (counts[key] ?? 0) + 1;
  if (query.query.trim() === "" || query.rationale.trim() === "") {
    addError(errors, QUERIES_FILE, query.id, "query and rationale must not be empty");
  }
  if (containsProposalIdLiteral(JSON.stringify(query))) {
    addError(errors, QUERIES_FILE, query.id, "must not contain literal P-XXXX proposal ids");
  }
}

function validateQueryCounts(counts: Readonly<Record<string, number>>, errors: MutableValidation): void {
  for (const locale of ["es", "en-US"] as const) {
    for (const type of QUERY_TYPES) {
      const expected = EXPECTED_TYPE_COUNTS[type];
      for (const split of ["dev", "holdout"] as const) {
        const actual = counts[`${locale}:${type}:${split}`] ?? 0;
        if (actual !== expected[split]) {
          addError(
            errors,
            QUERIES_FILE,
            `${locale}:${type}:${split}`,
            `expected ${String(expected[split])} queries, found ${String(actual)}`,
          );
        }
      }
    }
  }
}

export function validateQueries(
  errors: MutableValidation,
  corpus: readonly CorpusRule[],
  latency: readonly LatencyRule[],
): void {
  const queries = loadQueries();
  if (!Array.isArray(queries)) {
    addError(errors, QUERIES_FILE, "", "queries.json must be an array");
    return;
  }
  errors.counts["queries"] = queries.length;
  if (queries.length !== 80) {
    addError(errors, QUERIES_FILE, "", `expected 80 queries, found ${String(queries.length)}`);
  }
  const ids = new Set<string>();
  const counts: Record<string, number> = {};
  for (const query of queries) {
    validateQueryShape(query, ids, counts, errors);
  }
  validateQueryCounts(counts, errors);
  for (let number = 1; number <= 40; number += 1) {
    for (const prefix of ["ES", "EN"] as const) {
      const id = `Q-${prefix}-${String(number).padStart(3, "0")}`;
      if (!ids.has(id)) {
        addError(errors, QUERIES_FILE, "", `missing query ${id}`);
      }
    }
  }
  validateQueryMirrorPairs(queries, errors);
  const corpusById = new Map(corpus.map((rule) => [rule.id, rule]));
  const docMaps = buildDocTokenMaps(corpus, latency);
  for (const query of queries) {
    validateExpectedIds({ query, corpusById, docMaps, errors });
  }
}

export function validateQueriesWithCorpus(
  errors: MutableValidation,
  corpus: readonly CorpusRule[],
  latency: readonly LatencyRule[],
): void {
  validateQueries(errors, corpus, latency);
  validateCrossLanguage(errors, corpus);
}
