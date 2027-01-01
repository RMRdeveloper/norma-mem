import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import test from "node:test";

import { buildContextFromRules } from "#core/context.ts";
import { searchRules } from "#core/search.ts";
import type { Locale, Rule } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";

import { makeRule } from "./helpers.ts";
import {
  ABSTENTION_THRESHOLD,
  BENCHMARK_LOCALES,
  CROSS_LANGUAGE_TOP3,
  ENGLISH_RULES,
  LATENCY_CORPUS_SIZE,
  MINIMUM_QUERIES_PER_LOCALE,
  MINIMUM_QUERIES_PER_TYPE,
  MINIMUM_RULES_PER_LOCALE,
  PRELIMINARY_CORPUS,
  PRELIMINARY_QUERIES,
  PRELIMINARY_RESULTS,
  QUERY_TYPES,
  RULE_MIRRORS,
  SEARCH_LATENCY_BUDGET_MS,
  SPANISH_RULES,
  TOP3_THRESHOLD,
  type BenchmarkQueryType,
  type BenchmarkSummary,
  type BenchmarkTypeSummary,
} from "./preliminary-benchmark.ts";

interface MutableTypeSummary {
  total: number;
  answerable: number;
  top1: number;
  top3: number;
  noAnswer: number;
  abstention: number;
}

function createTypeSummary(): MutableTypeSummary {
  return { total: 0, answerable: 0, top1: 0, top3: 0, noAnswer: 0, abstention: 0 };
}

function evaluateLocale(locale: Locale): BenchmarkSummary {
  const byType: Record<BenchmarkQueryType, MutableTypeSummary> = {
    literal: createTypeSummary(),
    paraphrase: createTypeSummary(),
    ambiguous: createTypeSummary(),
    no_answer: createTypeSummary(),
  };
  const totals = createTypeSummary();
  for (const query of PRELIMINARY_QUERIES.filter((item) => item.locale === locale)) {
    const typeSummary = byType[query.type];
    const hits = searchRules(PRELIMINARY_CORPUS, query.query, { limit: 5 });
    const ids = hits.map((hit) => hit.rule.id);
    typeSummary.total += 1;
    totals.total += 1;
    if (query.type === "no_answer") {
      typeSummary.noAnswer += 1;
      totals.noAnswer += 1;
      if (ids.length === 0) {
        typeSummary.abstention += 1;
        totals.abstention += 1;
      }
      continue;
    }
    typeSummary.answerable += 1;
    totals.answerable += 1;
    const firstId = ids[0];
    if (firstId !== undefined && query.expectedRuleIds.includes(firstId)) {
      typeSummary.top1 += 1;
      totals.top1 += 1;
    }
    if (ids.slice(0, 3).some((id) => query.expectedRuleIds.includes(id))) {
      typeSummary.top3 += 1;
      totals.top3 += 1;
    }
  }
  return {
    ...totals,
    top1Recall: totals.answerable === 0 ? 0 : totals.top1 / totals.answerable,
    top3Recall: totals.answerable === 0 ? 0 : totals.top3 / totals.answerable,
    abstentionRate: totals.noAnswer === 0 ? 0 : totals.abstention / totals.noAnswer,
    byType: {
      literal: { ...byType.literal },
      paraphrase: { ...byType.paraphrase },
      ambiguous: { ...byType.ambiguous },
      no_answer: { ...byType.no_answer },
    },
  };
}

function hitSnapshot(hit: ReturnType<typeof searchRules>[number]) {
  return { id: hit.rule.id, score: hit.score, snippet: hit.snippet, path: hit.path };
}

function reverseMirrors(): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(RULE_MIRRORS).map(([spanish, english]) => [english, spanish]));
}

function buildLatencyCorpus(): readonly Rule[] {
  const corpus: Rule[] = [];
  for (let index = 0; index < LATENCY_CORPUS_SIZE; index += 1) {
    const base = PRELIMINARY_CORPUS[index % PRELIMINARY_CORPUS.length];
    if (base === undefined) {
      throw new Error("Preliminary corpus is empty");
    }
    corpus.push(
      makeRule({
        id: `REG-PERF-${String(index + 1).padStart(3, "0")}`,
        title: base.title,
        body: base.body,
        status: base.status,
        version: base.version,
        owner: base.owner,
        tags: base.tags,
        scope: base.scope,
        updatedAt: base.updated_at,
        approvedBy: base.approved_by,
      }),
    );
  }
  return corpus;
}

test("preliminary corpus and queries cover both locales and required types", () => {
  assert.ok(SPANISH_RULES.length >= MINIMUM_RULES_PER_LOCALE);
  assert.ok(ENGLISH_RULES.length >= MINIMUM_RULES_PER_LOCALE);
  const corpusIds = new Set<string>(PRELIMINARY_CORPUS.map((rule) => rule.id));
  assert.equal(corpusIds.size, PRELIMINARY_CORPUS.length);
  for (const rule of PRELIMINARY_CORPUS) {
    for (const relation of rule.relations) {
      assert.ok(corpusIds.has(relation.target), `${rule.id} relation target ${relation.target}`);
    }
  }
  const queryIds = new Set(PRELIMINARY_QUERIES.map((query) => query.id));
  assert.equal(queryIds.size, PRELIMINARY_QUERIES.length);
  for (const locale of BENCHMARK_LOCALES) {
    const rows = PRELIMINARY_QUERIES.filter((query) => query.locale === locale);
    assert.ok(rows.length >= MINIMUM_QUERIES_PER_LOCALE, `${locale} has ${rows.length} queries`);
    for (const type of QUERY_TYPES) {
      const count = rows.filter((query) => query.type === type).length;
      assert.ok(count >= MINIMUM_QUERIES_PER_TYPE[type], `${locale} ${type} has ${count} queries`);
    }
    for (const query of rows) {
      if (query.type === "no_answer") {
        assert.deepEqual(query.expectedRuleIds, [], query.id);
        continue;
      }
      assert.ok(query.expectedRuleIds.length > 0, query.id);
      if (query.type === "ambiguous") {
        assert.ok(query.expectedRuleIds.length >= 2, query.id);
      }
      for (const id of query.expectedRuleIds) {
        assert.ok(corpusIds.has(id), `${query.id} expects ${id}`);
      }
    }
  }
});

test("preliminary benchmark meets top-3 and abstention thresholds per locale and matches recorded results", () => {
  for (const locale of BENCHMARK_LOCALES) {
    const measured = evaluateLocale(locale);
    assert.deepEqual(measured, PRELIMINARY_RESULTS[locale]);
    assert.ok(measured.top3Recall >= TOP3_THRESHOLD, `${locale} top-3 recall ${measured.top3Recall}`);
    assert.ok(measured.abstentionRate >= ABSTENTION_THRESHOLD, `${locale} abstention ${measured.abstentionRate}`);
    assert.equal(measured.noAnswer, 5);
    assert.equal(measured.abstention, measured.noAnswer);
    for (const type of QUERY_TYPES) {
      const expectedType: BenchmarkTypeSummary = PRELIMINARY_RESULTS[locale].byType[type];
      assert.deepEqual(measured.byType[type], expectedType);
    }
  }
});

test("preliminary searches are stable across runs and independent of corpus order", () => {
  const reversed = PRELIMINARY_CORPUS.toReversed();
  for (const query of PRELIMINARY_QUERIES) {
    const first = searchRules(PRELIMINARY_CORPUS, query.query, { limit: 5 });
    const second = searchRules(PRELIMINARY_CORPUS, query.query, { limit: 5 });
    assert.deepEqual(
      second.map((hit) => hitSnapshot(hit)),
      first.map((hit) => hitSnapshot(hit)),
      query.id,
    );
    const reversedHits = searchRules(reversed, query.query, { limit: 5 });
    assert.deepEqual(
      reversedHits.map((hit) => hitSnapshot(hit)),
      first.map((hit) => hitSnapshot(hit)),
      query.id,
    );
  }
});

test("preliminary context uses the same engine and never translates rule bodies", () => {
  for (const query of PRELIMINARY_QUERIES) {
    const messages = getMessages(query.locale).context;
    const result = buildContextFromRules({ rules: PRELIMINARY_CORPUS, task: query.query, limit: 5, messages });
    if (query.type === "no_answer") {
      assert.equal(result.notFound, true, query.id);
      assert.deepEqual(result.results, [], query.id);
      assert.equal(result.markdown.includes(messages.notFoundMessage), true, query.id);
      continue;
    }
    assert.equal(result.notFound, false, query.id);
    assert.ok(
      result.results.some((hit) => query.expectedRuleIds.includes(hit.rule.id)),
      query.id,
    );
    const topRule = result.results[0]?.rule;
    assert.ok(topRule !== undefined, query.id);
    assert.equal(result.markdown.includes(topRule.body), true, query.id);
    const foreignRule = query.locale === "es" ? ENGLISH_RULES[0] : SPANISH_RULES[0];
    assert.ok(foreignRule !== undefined, query.id);
    const cross = buildContextFromRules({ rules: [foreignRule], task: query.query, limit: 1, messages });
    if (!cross.notFound) {
      assert.equal(cross.markdown.includes(foreignRule.body), true, query.id);
    }
  }
});

test("cross-language recall is recorded as an informational metric", () => {
  const otherRules: Readonly<Record<Locale, readonly Rule[]>> = {
    es: ENGLISH_RULES,
    "en-US": SPANISH_RULES,
  };
  const reverse = reverseMirrors();
  for (const locale of BENCHMARK_LOCALES) {
    const answerable = PRELIMINARY_QUERIES.filter((query) => query.locale === locale && query.type !== "no_answer");
    let matched = 0;
    for (const query of answerable) {
      const mapping = locale === "es" ? RULE_MIRRORS : reverse;
      const expectedForeign = new Set<string>();
      for (const id of query.expectedRuleIds) {
        const mapped = mapping[id];
        if (mapped !== undefined) {
          expectedForeign.add(mapped);
        }
      }
      const ids = searchRules(otherRules[locale], query.query, { limit: 5 }).map((hit) => hit.rule.id);
      if (ids.slice(0, 3).some((id) => expectedForeign.has(id))) {
        matched += 1;
      }
    }
    const recorded = CROSS_LANGUAGE_TOP3[locale];
    assert.equal(recorded.matched, matched, locale);
    assert.equal(recorded.answerable, answerable.length, locale);
    assert.ok(Math.abs(recorded.top3Recall - matched / answerable.length) < 1e-9, locale);
  }
});

test("preliminary search stays within the latency budget on a 100-rule corpus", () => {
  const corpus = buildLatencyCorpus();
  assert.equal(corpus.length, LATENCY_CORPUS_SIZE);
  let slowest = 0;
  for (const query of PRELIMINARY_QUERIES) {
    const started = performance.now();
    searchRules(corpus, query.query, { limit: 5 });
    const elapsed = performance.now() - started;
    if (elapsed > slowest) {
      slowest = elapsed;
    }
  }
  assert.ok(slowest < SEARCH_LATENCY_BUDGET_MS, `slowest query took ${slowest} ms`);
});
