import { runGuardedCli } from "./binary.ts";
import { parseContextIds } from "./context-markdown.ts";
import type { McpClient } from "./mcp-client.ts";
import type { SearchExecution, SearchVariant, VariantObservation } from "./search-types.ts";
import type { Locale } from "./types.ts";

export interface ObservationQuery {
  readonly query: string;
  readonly locale: Locale;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseResultsArray(value: unknown): readonly { readonly id: string; readonly score: number }[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const items: { readonly id: string; readonly score: number }[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item["id"] !== "string" || typeof item["score"] !== "number") {
      return null;
    }
    items.push({ id: item["id"], score: item["score"] });
  }
  return items;
}

function parseFailure(iface: SearchVariant, error: string, durationMs: number): VariantObservation {
  return {
    interface: iface,
    ids: [],
    scores: null,
    abstention: false,
    headings_count: 0,
    parse_state: "parse_error",
    error,
    duration_ms: durationMs,
  };
}

function observationFromResults(input: {
  readonly iface: SearchVariant;
  readonly results: readonly { readonly id: string; readonly score: number }[];
  readonly notFound: boolean;
  readonly durationMs: number;
  readonly headingsCount: number;
  readonly markdownAbstention?: boolean;
}): VariantObservation {
  const { iface, results, notFound, durationMs } = input;
  const markdownAbstention = input.markdownAbstention ?? results.length === 0;
  if (results.length === 0) {
    if (!notFound || !markdownAbstention) {
      return parseFailure(iface, "empty_results_without_abstention_contract", durationMs);
    }
    return {
      interface: iface,
      ids: [],
      scores: iface === "mcp_context" ? null : [],
      abstention: true,
      headings_count: input.headingsCount,
      parse_state: "abstention",
      error: null,
      duration_ms: durationMs,
    };
  }
  if (notFound || markdownAbstention) {
    return parseFailure(iface, "results_present_with_abstention_flag", durationMs);
  }
  return {
    interface: iface,
    ids: results.map((item) => item.id),
    scores: iface === "mcp_context" ? null : results.map((item) => item.score),
    abstention: false,
    headings_count: input.headingsCount,
    parse_state: "ok",
    error: null,
    duration_ms: durationMs,
  };
}

export function parseCliSearchOutput(text: string, durationMs: number): VariantObservation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    return parseFailure("cli_search", `invalid_json:${error instanceof Error ? error.message : "parse"}`, durationMs);
  }
  if (!isRecord(parsed) || typeof parsed["not_found"] !== "boolean") {
    return parseFailure("cli_search", "missing_not_found", durationMs);
  }
  const results = parseResultsArray(parsed["results"]);
  if (results === null) {
    return parseFailure("cli_search", "invalid_results", durationMs);
  }
  return observationFromResults({
    iface: "cli_search",
    results,
    notFound: parsed["not_found"],
    durationMs,
    headingsCount: 0,
  });
}

export function parseCliContextOutput(input: {
  readonly text: string;
  readonly locale: Locale;
  readonly durationMs: number;
}): VariantObservation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.text) as unknown;
  } catch (error) {
    return parseFailure(
      "cli_context",
      `invalid_json:${error instanceof Error ? error.message : "parse"}`,
      input.durationMs,
    );
  }
  if (!isRecord(parsed) || typeof parsed["not_found"] !== "boolean" || typeof parsed["markdown"] !== "string") {
    return parseFailure("cli_context", "invalid_context_payload", input.durationMs);
  }
  const results = parseResultsArray(parsed["results"]);
  if (results === null) {
    return parseFailure("cli_context", "invalid_results", input.durationMs);
  }
  const markdownParse = parseContextIds(parsed["markdown"], input.locale);
  if (!markdownParse.ok) {
    return parseFailure("cli_context", markdownParse.error ?? "context_parse_error", input.durationMs);
  }
  const jsonIds = results.map((item) => item.id);
  if (jsonIds.length !== markdownParse.ids.length || jsonIds.some((id, index) => id !== markdownParse.ids[index])) {
    return parseFailure("cli_context", "context_json_markdown_ids_mismatch", input.durationMs);
  }
  return observationFromResults({
    iface: "cli_context",
    results,
    notFound: parsed["not_found"],
    durationMs: input.durationMs,
    headingsCount: markdownParse.headings_count,
    markdownAbstention: markdownParse.abstention,
  });
}

export function parseMcpSearchOutput(text: string, durationMs: number): VariantObservation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    return parseFailure(
      "mcp_search_rules",
      `invalid_json:${error instanceof Error ? error.message : "parse"}`,
      durationMs,
    );
  }
  if (!isRecord(parsed) || typeof parsed["not_found"] !== "boolean") {
    return parseFailure("mcp_search_rules", "missing_not_found", durationMs);
  }
  const results = parseResultsArray(parsed["results"]);
  if (results === null) {
    return parseFailure("mcp_search_rules", "invalid_results", durationMs);
  }
  return observationFromResults({
    iface: "mcp_search_rules",
    results,
    notFound: parsed["not_found"],
    durationMs,
    headingsCount: 0,
  });
}

export function parseMcpContextOutput(input: {
  readonly text: string;
  readonly locale: Locale;
  readonly durationMs: number;
}): VariantObservation {
  const parsed = parseContextIds(input.text, input.locale);
  if (!parsed.ok) {
    return parseFailure("mcp_context", parsed.error ?? "context_parse_error", input.durationMs);
  }
  if (parsed.abstention) {
    return {
      interface: "mcp_context",
      ids: [],
      scores: null,
      abstention: true,
      headings_count: parsed.headings_count,
      parse_state: "abstention",
      error: null,
      duration_ms: input.durationMs,
    };
  }
  return {
    interface: "mcp_context",
    ids: parsed.ids,
    scores: null,
    abstention: false,
    headings_count: parsed.headings_count,
    parse_state: "ok",
    error: null,
    duration_ms: input.durationMs,
  };
}

export async function observeCli(input: {
  readonly execution: SearchExecution;
  readonly workspace: string;
  readonly query: ObservationQuery;
  readonly command: "search" | "context";
}): Promise<VariantObservation> {
  const args =
    input.command === "search"
      ? ["search", input.query.query, "--lang", input.query.locale, "--limit", "5", "--json"]
      : ["context", input.query.query, "--lang", input.query.locale, "--limit", "5", "--json"];
  const result = await runGuardedCli(
    input.execution.verifier,
    input.execution.binary,
    { workspaceRoot: input.workspace, cwd: input.workspace, expectedRoot: input.workspace, hasNorma: true },
    { cwd: input.workspace, args, timeoutMs: 30000 },
  );
  if (result.exitCode !== 0 || result.stderr !== "" || result.timedOut) {
    const iface: SearchVariant = input.command === "search" ? "cli_search" : "cli_context";
    return parseFailure(
      iface,
      `cli_failed:exit=${String(result.exitCode)}:timeout=${String(result.timedOut)}:${result.stderr.slice(0, 160)}`,
      result.durationMs,
    );
  }
  return input.command === "search"
    ? parseCliSearchOutput(result.stdout, result.durationMs)
    : parseCliContextOutput({ text: result.stdout, locale: input.query.locale, durationMs: result.durationMs });
}

export async function observeMcpSearch(input: {
  readonly client: McpClient;
  readonly query: ObservationQuery;
}): Promise<VariantObservation> {
  const result = await input.client.callToolJson("norma_search_rules", { query: input.query.query, limit: 5 });
  if (result.isError) {
    return parseFailure("mcp_search_rules", `mcp_tool_error:${result.text.slice(0, 160)}`, result.durationMs);
  }
  return parseMcpSearchOutput(result.text, result.durationMs);
}

export async function observeMcpContext(input: {
  readonly client: McpClient;
  readonly query: ObservationQuery;
}): Promise<VariantObservation> {
  const result = await input.client.callTool("norma_context", { task: input.query.query, limit: 5 });
  if (result.isError) {
    return parseFailure("mcp_context", `mcp_tool_error:${result.text.slice(0, 160)}`, result.durationMs);
  }
  return parseMcpContextOutput({ text: result.text, locale: input.query.locale, durationMs: result.durationMs });
}
