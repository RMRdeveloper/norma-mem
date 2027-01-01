import { forEachSequential, mapSequential } from "./async-utils.ts";
import { openReadOnlySession } from "./search-session.ts";
import type { SearchExecution, SearchVariant, VariantObservation } from "./search-types.ts";
import { observeCli, observeMcpContext, observeMcpSearch } from "./search-variants.ts";
import type { CrossLanguageQuery, Locale } from "./types.ts";

export interface CrossLanguageRecord {
  readonly query_id: string;
  readonly mirror_pair_id: string;
  readonly locale: Locale;
  readonly target_locale: Locale;
  readonly query: string;
  readonly target_ids: readonly string[];
  readonly variants: Readonly<Record<SearchVariant, VariantObservation>>;
  readonly any_target_hit: boolean;
  readonly abstained_in_all_variants: boolean;
}

function summarizeVariant(observation: VariantObservation): VariantObservation {
  return observation;
}

async function collectCrossLocale(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly CrossLanguageQuery[];
  readonly locale: Locale;
}): Promise<readonly CrossLanguageRecord[]> {
  if (input.queries.length === 0) {
    return [];
  }
  const client = await openReadOnlySession(input.execution, { workspace: input.workspace, locale: input.locale });
  try {
    const records = await mapSequential(input.queries, async (query): Promise<CrossLanguageRecord> => {
      const variants: Record<SearchVariant, VariantObservation> = {
        cli_search: summarizeVariant(
          await observeCli({ execution: input.execution, workspace: input.workspace, query, command: "search" }),
        ),
        cli_context: summarizeVariant(
          await observeCli({ execution: input.execution, workspace: input.workspace, query, command: "context" }),
        ),
        mcp_search_rules: summarizeVariant(await observeMcpSearch({ client, query })),
        mcp_context: summarizeVariant(await observeMcpContext({ client, query })),
      };
      const observations = Object.values(variants);
      return {
        query_id: query.id,
        mirror_pair_id: query.mirror_pair_id,
        locale: query.locale,
        target_locale: query.target_locale,
        query: query.query,
        target_ids: query.target_ids,
        variants,
        any_target_hit: observations.some(
          (observation) =>
            observation.parse_state !== "parse_error" &&
            observation.ids.slice(0, 3).some((id) => query.target_ids.includes(id)),
        ),
        abstained_in_all_variants: observations.every(
          (observation) => observation.parse_state !== "parse_error" && observation.abstention,
        ),
      };
    });
    return records;
  } finally {
    await client.close();
  }
}

export async function runCrossLanguage(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly CrossLanguageQuery[];
}): Promise<readonly CrossLanguageRecord[]> {
  const locales: readonly Locale[] = ["es", "en-US"];
  const results: CrossLanguageRecord[] = [];
  await forEachSequential(locales, async (locale) => {
    const scoped = input.queries
      .filter((query) => query.locale === locale)
      .toSorted((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
    const records = await collectCrossLocale({
      execution: input.execution,
      workspace: input.workspace,
      queries: scoped,
      locale,
    });
    results.push(...records);
  });
  return results;
}
