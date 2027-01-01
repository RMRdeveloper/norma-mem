import { performance } from "node:perf_hooks";

import { forEachSequential, mapSequential, repeatSequential } from "./async-utils.ts";
import type { McpClient } from "./mcp-client.ts";
import { openReadOnlySession } from "./search-session.ts";
import type { LatencyMeasurement, SearchExecution, SearchVariant, VariantObservation } from "./search-types.ts";
import { observeCli, observeMcpContext, observeMcpSearch, type ObservationQuery } from "./search-variants.ts";
import type { Locale, SearchQuery } from "./types.ts";

export const LATENCY_PASSES = 10;
export const LATENCY_WARMUPS = 5;
export const LATENCY_GATE_MS = 1000;
export const LATENCY_PERCENTILE = 0.95;

export function percentile95(durations: readonly number[]): number {
  if (durations.length === 0) {
    throw new RangeError("percentile95 requires at least one duration");
  }
  const sorted = [...durations].toSorted((left, right) => left - right);
  const index = Math.ceil(LATENCY_PERCENTILE * sorted.length) - 1;
  const value = sorted[index];
  if (value === undefined) {
    throw new RangeError("percentile95 index out of range");
  }
  return value;
}

async function warmupCli(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly query: ObservationQuery;
  readonly command: "search" | "context";
  readonly errors: string[];
}): Promise<void> {
  await repeatSequential(LATENCY_WARMUPS, async () => {
    const observation = await observeCli({
      execution: input.execution,
      workspace: input.workspace,
      query: input.query,
      command: input.command,
    });
    if (observation.parse_state === "parse_error") {
      input.errors.push(`warmup:${observation.error ?? "unknown"}`);
    }
  });
}

async function runCliPasses(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly ObservationQuery[];
  readonly command: "search" | "context";
  readonly durations: number[];
  readonly errors: string[];
}): Promise<void> {
  await repeatSequential(LATENCY_PASSES, async (passIndex) => {
    await forEachSequential(input.queries, async (query, queryIndex) => {
      const observation = await observeCli({
        execution: input.execution,
        workspace: input.workspace,
        query,
        command: input.command,
      });
      if (observation.parse_state === "parse_error") {
        input.errors.push(`pass${String(passIndex + 1)}:query${String(queryIndex)}:${observation.error ?? "unknown"}`);
        return;
      }
      input.durations.push(observation.duration_ms);
    });
  });
}

export async function measureCliCombo(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly SearchQuery[];
  readonly locale: Locale;
  readonly command: "search" | "context";
}): Promise<LatencyMeasurement> {
  const firstQuery = input.queries[0];
  if (firstQuery === undefined) {
    throw new RangeError(`No latency queries for ${input.locale}/${input.command}`);
  }
  const durations: number[] = [];
  const errors: string[] = [];
  await warmupCli({
    execution: input.execution,
    workspace: input.workspace,
    query: firstQuery,
    command: input.command,
    errors,
  });
  await runCliPasses({
    execution: input.execution,
    workspace: input.workspace,
    queries: input.queries,
    command: input.command,
    durations,
    errors,
  });
  return {
    interface: "cli",
    command: input.command,
    locale: input.locale,
    queries_count: input.queries.length,
    warmups: LATENCY_WARMUPS,
    passes: LATENCY_PASSES,
    n: durations.length,
    p95_ms: durations.length === 0 ? null : Math.round(percentile95(durations) * 100) / 100,
    durations_ms: durations,
    errors,
  };
}

function callMcpMeasured(input: {
  readonly client: McpClient;
  readonly query: ObservationQuery;
  readonly command: "search" | "context";
}): Promise<VariantObservation> {
  return input.command === "search"
    ? observeMcpSearch({ client: input.client, query: input.query })
    : observeMcpContext({ client: input.client, query: input.query });
}

async function warmupMcp(input: {
  readonly client: McpClient;
  readonly query: ObservationQuery;
  readonly command: "search" | "context";
  readonly errors: string[];
}): Promise<void> {
  await repeatSequential(LATENCY_WARMUPS, async () => {
    const observation = await callMcpMeasured({ client: input.client, query: input.query, command: input.command });
    if (observation.parse_state === "parse_error") {
      input.errors.push(`warmup:${observation.error ?? "unknown"}`);
    }
  });
}

async function runMcpPasses(input: {
  readonly client: McpClient;
  readonly queries: readonly ObservationQuery[];
  readonly command: "search" | "context";
  readonly durations: number[];
  readonly errors: string[];
}): Promise<void> {
  await repeatSequential(LATENCY_PASSES, async (passIndex) => {
    await forEachSequential(input.queries, async (query, queryIndex) => {
      const observation = await callMcpMeasured({ client: input.client, query, command: input.command });
      if (observation.parse_state === "parse_error") {
        input.errors.push(`pass${String(passIndex + 1)}:query${String(queryIndex)}:${observation.error ?? "unknown"}`);
        return;
      }
      input.durations.push(observation.duration_ms);
    });
  });
}

export async function measureMcpCombo(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly SearchQuery[];
  readonly locale: Locale;
  readonly command: "search" | "context";
}): Promise<LatencyMeasurement> {
  const firstQuery = input.queries[0];
  if (firstQuery === undefined) {
    throw new RangeError(`No latency queries for ${input.locale}/${input.command}`);
  }
  const started = performance.now();
  const client = await openReadOnlySession(input.execution, { workspace: input.workspace, locale: input.locale });
  const sessionInitMs = performance.now() - started;
  const durations: number[] = [];
  const errors: string[] = [];
  try {
    await warmupMcp({ client, query: firstQuery, command: input.command, errors });
    await runMcpPasses({ client, queries: input.queries, command: input.command, durations, errors });
  } finally {
    await client.close();
  }
  return {
    interface: "mcp",
    command: input.command,
    locale: input.locale,
    queries_count: input.queries.length,
    warmups: LATENCY_WARMUPS,
    passes: LATENCY_PASSES,
    n: durations.length,
    p95_ms: durations.length === 0 ? null : Math.round(percentile95(durations) * 100) / 100,
    durations_ms: durations,
    errors,
    session_init_ms: Math.round(sessionInitMs * 100) / 100,
  };
}

interface AbstentionRecord {
  readonly query_id: string;
  readonly locale: Locale;
  readonly variants: Readonly<Record<SearchVariant, VariantObservation>>;
  readonly abstention_ok: boolean;
}

async function checkAbstentionLocale(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly SearchQuery[];
  readonly locale: Locale;
}): Promise<readonly AbstentionRecord[]> {
  if (input.queries.length === 0) {
    return [];
  }
  const client = await openReadOnlySession(input.execution, { workspace: input.workspace, locale: input.locale });
  try {
    return await mapSequential(input.queries, async (query) => {
      const variants: Record<SearchVariant, VariantObservation> = {
        cli_search: await observeCli({
          execution: input.execution,
          workspace: input.workspace,
          query,
          command: "search",
        }),
        cli_context: await observeCli({
          execution: input.execution,
          workspace: input.workspace,
          query,
          command: "context",
        }),
        mcp_search_rules: await observeMcpSearch({ client, query }),
        mcp_context: await observeMcpContext({ client, query }),
      };
      const abstentionOk = Object.values(variants).every(
        (observation) => observation.parse_state !== "parse_error" && observation.abstention,
      );
      return { query_id: query.id, locale: input.locale, variants, abstention_ok: abstentionOk };
    });
  } finally {
    await client.close();
  }
}

export async function checkLatencyFixtureAbstention(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly SearchQuery[];
}): Promise<{ readonly records: readonly AbstentionRecord[]; readonly failures: readonly string[] }> {
  const locales: readonly Locale[] = ["es", "en-US"];
  const recordsByLocale = await mapSequential(locales, (locale) => {
    const scoped = input.queries
      .filter((query) => query.locale === locale)
      .toSorted((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
    return checkAbstentionLocale({
      execution: input.execution,
      workspace: input.workspace,
      queries: scoped,
      locale,
    });
  });
  const allRecords: AbstentionRecord[] = recordsByLocale.flat();
  const failures: string[] = [];
  for (const record of allRecords) {
    for (const variant of Object.keys(record.variants) as SearchVariant[]) {
      const observation = record.variants[variant];
      if (observation.parse_state === "parse_error" || !observation.abstention) {
        failures.push(
          `latency_fixture_abstention:${record.query_id}:${variant}:${observation.error ?? "returned_results"}`,
        );
      }
    }
  }
  return { records: allRecords, failures };
}

export function evaluateLatencyGate(input: {
  readonly combinations: readonly LatencyMeasurement[];
  readonly expectedQueriesByLocale: Readonly<Record<Locale, number>>;
}): readonly string[] {
  const failures: string[] = [];
  if (input.combinations.length !== 8) {
    failures.push(`latency_combinations:${String(input.combinations.length)}/8`);
  }
  for (const combination of input.combinations) {
    const label = `${combination.interface}_${combination.command}_${combination.locale}`;
    const expectedN = (input.expectedQueriesByLocale[combination.locale] ?? 0) * LATENCY_PASSES;
    if (combination.n !== expectedN || combination.durations_ms.length !== expectedN) {
      failures.push(`latency_n:${label}:${String(combination.n)}/${String(expectedN)}`);
    }
    if (combination.errors.length > 0) {
      failures.push(`latency_errors:${label}:${String(combination.errors.length)}`);
    }
    if (combination.p95_ms === null || combination.p95_ms >= LATENCY_GATE_MS) {
      failures.push(`latency_p95:${label}:${String(combination.p95_ms)}`);
    }
  }
  return failures;
}
