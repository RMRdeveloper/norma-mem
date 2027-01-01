import type { BinarySpec, BinaryVerifier } from "./binary.ts";
import type { McpClient } from "./mcp-client.ts";
import type { CrossLanguageQuery, LatencyRule, Locale, SearchQuery, Split } from "./types.ts";

export type SearchVariant = "cli_search" | "cli_context" | "mcp_search_rules" | "mcp_context";

export const SEARCH_VARIANTS: readonly SearchVariant[] = [
  "cli_search",
  "cli_context",
  "mcp_search_rules",
  "mcp_context",
];

export interface VariantObservation {
  readonly interface: SearchVariant;
  readonly ids: readonly string[];
  readonly scores: readonly number[] | null;
  readonly abstention: boolean;
  readonly headings_count: number;
  readonly parse_state: "ok" | "abstention" | "parse_error";
  readonly error: string | null;
  readonly duration_ms: number;
}

export interface PassObservation {
  readonly pass: number;
  readonly order: "query_id" | "seeded_random";
  readonly variants: Readonly<Record<SearchVariant, VariantObservation>>;
}

export interface QueryEvaluation {
  readonly query_id: string;
  readonly mirror_pair_id: string;
  readonly locale: Locale;
  readonly type: SearchQuery["type"];
  readonly split: Split;
  readonly query: string;
  readonly expected_ids: readonly string[];
  readonly variants: Readonly<Record<SearchVariant, VariantObservation>>;
  readonly top1: Readonly<Record<SearchVariant, boolean>>;
  readonly top3: Readonly<Record<SearchVariant, boolean>>;
  readonly purity: Readonly<Record<SearchVariant, boolean>>;
  readonly abstention_correct: Readonly<Record<SearchVariant, boolean>>;
  readonly interface_consistency_ok: boolean;
  readonly interface_consistency_errors: readonly string[];
  readonly score_consistency_ok: boolean;
  readonly score_consistency_errors: readonly string[];
  readonly stability_ok: boolean;
  readonly stability_errors: readonly string[];
  readonly passes_count: number;
}

export interface SearchExecution {
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
}

export interface SearchBlockOptions {
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  readonly runId: string;
  readonly dev: boolean;
  readonly tmpRoot?: string;
}

export interface LatencyMeasurement {
  readonly interface: "cli" | "mcp";
  readonly command: "search" | "context";
  readonly locale: Locale;
  readonly queries_count: number;
  readonly warmups: number;
  readonly passes: number;
  readonly n: number;
  readonly p95_ms: number | null;
  readonly durations_ms: readonly number[];
  readonly errors: readonly string[];
  readonly session_init_ms?: number;
}

export interface SearchBlockResult {
  readonly block: "search";
  readonly queries: readonly QueryEvaluation[];
  readonly cross_language: readonly unknown[];
  readonly latency_fixture_abstention: readonly unknown[];
  readonly latency: {
    readonly fixture: "latency-100";
    readonly passes: number;
    readonly warmups: number;
    readonly percentile: string;
    readonly combinations: readonly LatencyMeasurement[];
    readonly environment: Readonly<Record<string, unknown>>;
  };
  readonly aggregates: Readonly<Record<string, unknown>>;
  readonly stability: Readonly<Record<string, unknown>>;
  readonly gate: { readonly pass: boolean; readonly failures: readonly string[] };
  readonly counts: Readonly<Record<string, number>>;
  readonly limitations: readonly string[];
  readonly fixture_resolved: readonly Record<string, unknown>[];
  readonly duration_ms: number;
}

export interface SearchCatalogs {
  readonly corpusIdsByLocale: Readonly<Record<Locale, ReadonlySet<string>>>;
  readonly latencyRules: readonly LatencyRule[];
}

export interface CrossExecutionInput {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly query: CrossLanguageQuery;
}

export interface AccuracyInput {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly queries: readonly SearchQuery[];
  readonly passes: number;
  readonly seed: number;
}

export interface McpSessionFactory {
  readonly open: (input: { readonly workspace: string; readonly locale: Locale }) => Promise<McpClient>;
}
