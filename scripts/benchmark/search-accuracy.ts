import { forEachSequential } from "./async-utils.ts";
import { evaluateQuery } from "./search-eval.ts";
import { compareQueryIds, seededShuffle } from "./search-order.ts";
import { openReadOnlySession } from "./search-session.ts";
import type { AccuracyInput, PassObservation, QueryEvaluation, SearchVariant } from "./search-types.ts";
import { observeCli, observeMcpContext, observeMcpSearch } from "./search-variants.ts";
import type { Locale, SearchQuery } from "./types.ts";

interface PassDefinition {
  readonly pass: number;
  readonly order: PassObservation["order"];
  readonly queries: readonly SearchQuery[];
}

interface AccuracyObservations {
  readonly sorted: readonly SearchQuery[];
  readonly byQuery: ReadonlyMap<string, readonly PassObservation[]>;
  readonly passDefinitions: readonly PassDefinition[];
}

function buildPassDefinitions(queries: readonly SearchQuery[], seed: number): readonly PassDefinition[] {
  const sorted = [...queries].toSorted((left, right) => compareQueryIds(left, right));
  const shuffled = seededShuffle(sorted, seed);
  return [
    { pass: 1, order: "query_id", queries: sorted },
    { pass: 2, order: "query_id", queries: sorted },
    { pass: 3, order: "seeded_random", queries: shuffled },
  ];
}

async function collectPassObservations(input: {
  readonly accuracy: AccuracyInput;
  readonly pass: PassDefinition;
  readonly locale: Locale;
  readonly client: Awaited<ReturnType<typeof openReadOnlySession>>;
  readonly store: Map<string, PassObservation[]>;
}): Promise<void> {
  const scoped = input.pass.queries.filter((query) => query.locale === input.locale);
  await forEachSequential(scoped, async (query) => {
    const variants = {
      cli_search: await observeCli({
        execution: input.accuracy.execution,
        workspace: input.accuracy.workspace,
        query,
        command: "search",
      }),
      cli_context: await observeCli({
        execution: input.accuracy.execution,
        workspace: input.accuracy.workspace,
        query,
        command: "context",
      }),
      mcp_search_rules: await observeMcpSearch({ client: input.client, query }),
      mcp_context: await observeMcpContext({ client: input.client, query }),
    };
    const existing = input.store.get(query.id) ?? [];
    existing.push({ pass: input.pass.pass, order: input.pass.order, variants });
    input.store.set(query.id, existing);
  });
}

async function collectLocale(input: {
  readonly accuracy: AccuracyInput;
  readonly passes: readonly PassDefinition[];
  readonly locale: Locale;
  readonly store: Map<string, PassObservation[]>;
}): Promise<void> {
  const hasQueries = input.passes.some((pass) => pass.queries.some((query) => query.locale === input.locale));
  if (!hasQueries) {
    return;
  }
  const client = await openReadOnlySession(input.accuracy.execution, {
    workspace: input.accuracy.workspace,
    locale: input.locale,
  });
  try {
    await forEachSequential(input.passes, async (pass) => {
      await collectPassObservations({
        accuracy: input.accuracy,
        pass,
        locale: input.locale,
        client,
        store: input.store,
      });
    });
  } finally {
    await client.close();
  }
}

export async function collectAccuracyObservations(input: {
  readonly accuracy: AccuracyInput;
  readonly passes: readonly PassDefinition[];
}): Promise<AccuracyObservations> {
  const store = new Map<string, PassObservation[]>();
  const locales: readonly Locale[] = ["es", "en-US"];
  await forEachSequential(locales, async (locale) => {
    await collectLocale({ accuracy: input.accuracy, passes: input.passes, locale, store });
  });
  const sorted = [...input.accuracy.queries].toSorted((left, right) => compareQueryIds(left, right));
  return { sorted, byQuery: store, passDefinitions: input.passes };
}

export async function runAccuracy(input: {
  readonly accuracy: AccuracyInput;
  readonly corpusIdsByLocale: Readonly<Record<Locale, ReadonlySet<string>>>;
}): Promise<{ readonly evaluations: readonly QueryEvaluation[]; readonly failures: readonly string[] }> {
  const passes = buildPassDefinitions(input.accuracy.queries, input.accuracy.seed);
  const observations = await collectAccuracyObservations({ accuracy: input.accuracy, passes });
  const evaluations: QueryEvaluation[] = [];
  const failures: string[] = [];
  for (const query of observations.sorted) {
    const queryPasses = observations.byQuery.get(query.id) ?? [];
    const otherLocaleIds = query.locale === "es" ? input.corpusIdsByLocale["en-US"] : input.corpusIdsByLocale.es;
    const evaluated = evaluateQuery({ query, passes: queryPasses, otherLocaleIds });
    evaluations.push(evaluated.evaluation);
    failures.push(...evaluated.failures);
  }
  return { evaluations, failures };
}

export type { SearchVariant };
