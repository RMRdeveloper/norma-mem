import { performance } from "node:perf_hooks";

import { mapSequential } from "./async-utils.ts";
import {
  loadCorpusRules,
  loadCrossLanguageQueries,
  loadFixtureDefinitions,
  loadLatencyRules,
  loadQueries,
} from "./data.ts";
import { environmentError } from "./errors.ts";
import { removePath } from "./files.ts";
import type { FixtureCatalogs } from "./fixture-actions.ts";
import { materializeFixture } from "./fixtures.ts";
import { runAccuracy } from "./search-accuracy.ts";
import { summarizeSearch } from "./search-aggregate.ts";
import { runCrossLanguage } from "./search-cross.ts";
import { latencyEnvironment } from "./search-environment.ts";
import {
  checkLatencyFixtureAbstention,
  evaluateLatencyGate,
  LATENCY_PASSES,
  LATENCY_WARMUPS,
  measureCliCombo,
  measureMcpCombo,
} from "./search-latency.ts";
import { compareQueryIds } from "./search-order.ts";
import type { LatencyMeasurement, SearchBlockOptions, SearchBlockResult, SearchExecution } from "./search-types.ts";
import type { Locale, ResolvedFixture, SearchQuery } from "./types.ts";
import { defaultTmpEvalRoot } from "./workspace-guard.ts";

const SEED = 20270101;

interface LatencyCombo {
  readonly locale: Locale;
  readonly command: "search" | "context";
}

function fixtureEntry(template: ResolvedFixture, role: string): Record<string, unknown> {
  return {
    fixture_id: template.fixture_id,
    role,
    locale: template.locale,
    refs: template.refs,
    state: template.state,
    initial_state_sha256: template.initial_state_sha256,
    expected_root_relative: template.expected_root_relative,
  };
}

function definitionById(id: string) {
  const definition = loadFixtureDefinitions().find((candidate) => candidate.id === id);
  if (definition === undefined) {
    throw environmentError("search_fixture_missing", `Fixture ${id} is required by the search block`);
  }
  return definition;
}

function latencyCombos(): readonly LatencyCombo[] {
  const combos: LatencyCombo[] = [];
  for (const locale of ["es", "en-US"] as const) {
    for (const command of ["search", "context"] as const) {
      combos.push({ locale, command });
    }
  }
  return combos;
}

function selectedQueriesForLatency(selected: readonly SearchQuery[]): Record<Locale, readonly SearchQuery[]> {
  const es = selected.filter((query) => query.locale === "es").toSorted((left, right) => compareQueryIds(left, right));
  const en = selected
    .filter((query) => query.locale === "en-US")
    .toSorted((left, right) => compareQueryIds(left, right));
  return { es, "en-US": en };
}

async function measureAll(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly byLocale: Record<Locale, readonly SearchQuery[]>;
}): Promise<readonly LatencyMeasurement[]> {
  const combos = latencyCombos();
  const cli = await mapSequential(combos, (combo) =>
    measureCliCombo({
      execution: input.execution,
      workspace: input.workspace,
      queries: input.byLocale[combo.locale],
      locale: combo.locale,
      command: combo.command,
    }),
  );
  const mcp = await mapSequential(combos, (combo) =>
    measureMcpCombo({
      execution: input.execution,
      workspace: input.workspace,
      queries: input.byLocale[combo.locale],
      locale: combo.locale,
      command: combo.command,
    }),
  );
  return [...cli, ...mcp];
}

async function materializeSearchFixtures(input: {
  readonly options: SearchBlockOptions;
  readonly catalogs: FixtureCatalogs;
  readonly tmpRoot: string;
}): Promise<{ readonly corpus: ResolvedFixture; readonly latency: ResolvedFixture }> {
  const corpus = await materializeFixture({
    fixture: definitionById("corpus-full"),
    catalogs: input.catalogs,
    binary: input.options.binary,
    verifier: input.options.verifier,
    runId: input.options.runId,
    purpose: "search-corpus",
    tmpRoot: input.tmpRoot,
  });
  try {
    const latency = await materializeFixture({
      fixture: definitionById("latency-100"),
      catalogs: input.catalogs,
      binary: input.options.binary,
      verifier: input.options.verifier,
      runId: input.options.runId,
      purpose: "search-latency",
      tmpRoot: input.tmpRoot,
    });
    return { corpus, latency };
  } catch (error) {
    removePath(corpus.workspace_root);
    throw error;
  }
}

interface WorkflowInput {
  readonly options: SearchBlockOptions;
  readonly execution: SearchExecution;
  readonly catalogs: FixtureCatalogs;
  readonly corpusIdsByLocale: Record<Locale, ReadonlySet<string>>;
  readonly fixtures: { readonly corpus: ResolvedFixture; readonly latency: ResolvedFixture };
}

async function computeSearchData(input: WorkflowInput): Promise<{
  readonly accuracy: Awaited<ReturnType<typeof runAccuracy>>;
  readonly cross: Awaited<ReturnType<typeof runCrossLanguage>>;
  readonly abstention: Awaited<ReturnType<typeof checkLatencyFixtureAbstention>>;
  readonly combinations: readonly LatencyMeasurement[];
  readonly selected: readonly SearchQuery[];
}> {
  const allQueries = loadQueries();
  const selected = input.options.dev ? allQueries.filter((query) => query.split === "dev") : allQueries;
  const accuracy = await runAccuracy({
    accuracy: {
      execution: input.execution,
      workspace: input.fixtures.corpus.workspace_root,
      queries: selected,
      passes: 3,
      seed: SEED,
    },
    corpusIdsByLocale: input.corpusIdsByLocale,
  });
  const cross = await runCrossLanguage({
    execution: input.execution,
    workspace: input.fixtures.corpus.workspace_root,
    queries: loadCrossLanguageQueries(),
  });
  const noAnswer = selected.filter((query) => query.type === "no_answer");
  const abstention = await checkLatencyFixtureAbstention({
    execution: input.execution,
    workspace: input.fixtures.latency.workspace_root,
    queries: noAnswer,
  });
  const byLocale = selectedQueriesForLatency(selected);
  const combinations = await measureAll({
    execution: input.execution,
    workspace: input.fixtures.latency.workspace_root,
    byLocale,
  });
  return { accuracy, cross, abstention, combinations, selected };
}

interface SearchData {
  readonly accuracy: Awaited<ReturnType<typeof runAccuracy>>;
  readonly cross: Awaited<ReturnType<typeof runCrossLanguage>>;
  readonly abstention: Awaited<ReturnType<typeof checkLatencyFixtureAbstention>>;
  readonly combinations: readonly LatencyMeasurement[];
  readonly selected: readonly SearchQuery[];
}

function buildSearchBlockResult(input: {
  readonly options: SearchBlockOptions;
  readonly workflowInput: WorkflowInput;
  readonly data: SearchData;
}): SearchBlockResult {
  const byLocale = selectedQueriesForLatency(input.data.selected);
  const latencyFailures = evaluateLatencyGate({
    combinations: input.data.combinations,
    expectedQueriesByLocale: { es: byLocale.es.length, "en-US": byLocale["en-US"].length },
  });
  const summary = summarizeSearch({
    evaluations: input.data.accuracy.evaluations,
    failures: [...input.data.accuracy.failures, ...input.data.abstention.failures, ...latencyFailures],
  });
  const limitations = input.options.dev
    ? ["Pilot run on dev split only; evidence_eligible is false and holdout queries were not executed."]
    : [];
  const fixtures = input.workflowInput.fixtures;
  return {
    block: "search",
    queries: input.data.accuracy.evaluations,
    cross_language: input.data.cross,
    latency_fixture_abstention: input.data.abstention.records,
    latency: {
      fixture: "latency-100",
      passes: LATENCY_PASSES,
      warmups: LATENCY_WARMUPS,
      percentile: "sorted[ceil(0.95*n)-1]",
      combinations: input.data.combinations,
      environment: latencyEnvironment(),
    },
    aggregates: summary.aggregates,
    stability: {
      seed: SEED,
      passes: 3,
      orders: ["query_id", "query_id", "seeded_random"],
      mismatches: input.data.accuracy.evaluations.flatMap((evaluation) => evaluation.stability_errors),
    },
    gate: summary.gate,
    counts: {
      ...summary.counts,
      cross_language: input.data.cross.length,
      latency_fixture_queries: input.data.abstention.records.length,
    },
    limitations,
    fixture_resolved: [fixtureEntry(fixtures.corpus, "corpus-full"), fixtureEntry(fixtures.latency, "latency-100")],
    duration_ms: 0,
  };
}

export async function runSearchBlock(options: SearchBlockOptions): Promise<SearchBlockResult> {
  const started = performance.now();
  const tmpRoot = options.tmpRoot ?? defaultTmpEvalRoot();
  const execution: SearchExecution = { binary: options.binary, verifier: options.verifier };
  const corpusRules = loadCorpusRules();
  const latencyRules = loadLatencyRules();
  const catalogs: FixtureCatalogs = {
    corpusById: new Map(corpusRules.map((rule) => [rule.id, rule])),
    latencyById: new Map(latencyRules.map((rule) => [rule.id, rule])),
  };
  const corpusIdsByLocale: Record<Locale, ReadonlySet<string>> = {
    es: new Set(corpusRules.filter((rule) => rule.locale === "es" && rule.status === "active").map((rule) => rule.id)),
    "en-US": new Set(
      corpusRules.filter((rule) => rule.locale === "en-US" && rule.status === "active").map((rule) => rule.id),
    ),
  };
  const fixtures = await materializeSearchFixtures({ options, catalogs, tmpRoot });
  try {
    const workflowInput: WorkflowInput = {
      options,
      execution,
      catalogs,
      corpusIdsByLocale,
      fixtures,
    };
    const data = await computeSearchData(workflowInput);
    const result = buildSearchBlockResult({ options, workflowInput, data });
    return { ...result, duration_ms: Math.round((performance.now() - started) * 100) / 100 };
  } finally {
    removePath(fixtures.latency.workspace_root);
    removePath(fixtures.corpus.workspace_root);
  }
}
