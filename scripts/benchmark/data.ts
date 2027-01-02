import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { parse as parseYaml } from "yaml";

import type { LexicalSpecData } from "./lint-lexical.ts";
import type { AgentTask, FluencyData, GoldenSet, McpTask, ProposalTask } from "./task-types.ts";
import type {
  CorpusRule,
  CrossLanguageQuery,
  FixtureDefinition,
  IntegrityCase,
  LatencyRule,
  LexicalVectorsFile,
  Locale,
  RuleRelation,
  SearchQuery,
} from "./types.ts";

export const REPO_ROOT = resolve(import.meta.dirname, "..", "..");
export const BENCHMARK_VERSION = "v0.2";
export const BENCHMARK_DATA_DIR = join("benchmarks", BENCHMARK_VERSION);
export const BENCHMARK_DATA_RELATIVE_DIR = `benchmarks/${BENCHMARK_VERSION}`;

const ES_AREAS = new Set(["FAC", "DES", "IMP", "ENV", "DEV", "RRH", "ACC", "PRI"]);
const EN_AREAS = new Set(["BIL", "DIS", "TAX", "SHI", "RET", "HRM", "ACS", "PRV"]);
const RULE_MARKDOWN = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/u;

export function versionedPath(...segments: readonly string[]): string {
  return join(REPO_ROOT, BENCHMARK_DATA_DIR, ...segments);
}

export function benchmarkDataRelativePath(...segments: readonly string[]): string {
  return [BENCHMARK_DATA_RELATIVE_DIR, ...segments].join("/");
}

export function benchmarkDataPath(...segments: readonly string[]): string {
  return join(REPO_ROOT, ...segments);
}

export function readJsonFile<T>(path: string): T {
  const text = readFileSync(path, "utf8");
  try {
    return JSON.parse(text) as T;
  } catch (error) {
    throw new TypeError(`Invalid JSON in ${path}`, { cause: error });
  }
}

export function readTextFile(path: string): string {
  return readFileSync(path, "utf8");
}

export function loadLexicalSpec(): LexicalSpecData {
  return readJsonFile<LexicalSpecData>(versionedPath("search", "lexical-spec.json"));
}

export function loadLexicalVectors(): LexicalVectorsFile {
  return readJsonFile<LexicalVectorsFile>(versionedPath("search", "lexical-vectors.json"));
}

export function loadQueries(): readonly SearchQuery[] {
  return readJsonFile<readonly SearchQuery[]>(versionedPath("search", "queries.json"));
}

export function loadCrossLanguageQueries(): readonly CrossLanguageQuery[] {
  return readJsonFile<readonly CrossLanguageQuery[]>(versionedPath("search", "cross_language_queries.json"));
}

export function loadLatencyRules(): readonly LatencyRule[] {
  return readJsonFile<readonly LatencyRule[]>(versionedPath("search", "latency_rules.json"));
}

export interface SeedOrder {
  readonly schema_version: number;
  readonly fixture: string;
  readonly mirror_pairs: readonly { readonly pair_id: string; readonly es: string; readonly "en-US": string }[];
  readonly order: readonly string[];
}

export function loadSeedOrder(): SeedOrder {
  return readJsonFile<SeedOrder>(versionedPath("corpus", "seed-order.json"));
}

export function loadFixtureDefinitions(): readonly FixtureDefinition[] {
  return readJsonFile<readonly FixtureDefinition[]>(versionedPath("fixtures", "definitions.json"));
}

export function loadIntegrityCases(): readonly IntegrityCase[] {
  return readJsonFile<readonly IntegrityCase[]>(versionedPath("integrity", "cases.json"));
}

export function localeForCorpusId(id: string): Locale {
  const area = id.split("-")[1] ?? "";
  if (ES_AREAS.has(area)) {
    return "es";
  }
  if (EN_AREAS.has(area)) {
    return "en-US";
  }
  throw new TypeError(`Unknown corpus rule area for ${id}`);
}

function normalizeStringList(value: unknown, label: string): readonly string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new TypeError(`Invalid string list in ${label}`);
  }
  return value;
}

function normalizeRelations(value: unknown, label: string): readonly RuleRelation[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new TypeError(`Invalid relations in ${label}`);
  }
  const relations: RuleRelation[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      throw new TypeError(`Invalid relation item in ${label}`);
    }
    const record = item as Record<string, unknown>;
    if (typeof record["type"] !== "string" || typeof record["target"] !== "string") {
      throw new TypeError(`Invalid relation fields in ${label}`);
    }
    relations.push({ type: record["type"], target: record["target"] });
  }
  return relations;
}

function requireString(raw: Record<string, unknown>, key: string, label: string): string {
  const value = raw[key];
  if (typeof value !== "string") {
    throw new TypeError(`Missing string field ${key} in ${label}`);
  }
  return value;
}

function parseVersion(value: unknown, label: string): number {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value;
  }
  throw new TypeError(`Invalid version in ${label}`);
}

export function parseRuleMarkdown(text: string, locale: Locale, path: string): CorpusRule {
  const match = RULE_MARKDOWN.exec(text);
  if (match === null) {
    throw new TypeError(`Missing frontmatter in ${path}`);
  }
  const parsed = parseYaml(match[1] ?? "") as unknown;
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new TypeError(`Invalid frontmatter in ${path}`);
  }
  const raw = parsed as Record<string, unknown>;
  const base: CorpusRule = {
    id: requireString(raw, "id", path),
    locale,
    title: requireString(raw, "title", path),
    status: requireString(raw, "status", path),
    version: parseVersion(raw["version"], path),
    owner: requireString(raw, "owner", path),
    tags: normalizeStringList(raw["tags"], path),
    scope: normalizeStringList(raw["scope"], path),
    relations: normalizeRelations(raw["relations"], path),
    updated_at: requireString(raw, "updated_at", path),
    approved_by: requireString(raw, "approved_by", path),
    body: (match[2] ?? "").trim(),
    path,
  };
  if (typeof raw["source"] === "string") {
    return { ...base, source: raw["source"] };
  }
  return base;
}

export function loadCorpusRules(): readonly CorpusRule[] {
  const dir = versionedPath("corpus", "rules");
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .toSorted();
  const rules: CorpusRule[] = [];
  for (const file of files) {
    const path = join(dir, file);
    const id = file.slice(0, -3);
    rules.push(parseRuleMarkdown(readTextFile(path), localeForCorpusId(id), path));
  }
  return rules;
}

export function listFilesRecursive(root: string): readonly string[] {
  const files: string[] = [];
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).toSorted((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
    )) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  };
  visit(root);
  return files;
}

export function listDatasetRelativePaths(): readonly string[] {
  const dataRoot = join(REPO_ROOT, BENCHMARK_DATA_DIR);
  const files = listFilesRecursive(dataRoot).map((full) => full.slice(REPO_ROOT.length + 1).replaceAll("\\", "/"));
  files.push("benchmarks/README.md");
  return files.toSorted();
}

export function listHarnessRelativePaths(): readonly string[] {
  const files: string[] = ["scripts/benchmark.mjs"];
  const dir = join(REPO_ROOT, "scripts", "benchmark");
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true }).toSorted((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
    )) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && full.endsWith(".ts")) {
        files.push(full.slice(REPO_ROOT.length + 1).replaceAll("\\", "/"));
      }
    }
  };
  walk(dir);
  return files.toSorted();
}

export function loadAgentTasks(): readonly AgentTask[] {
  return readJsonFile<readonly AgentTask[]>(versionedPath("agents", "tasks.json"));
}

export function loadMcpTasks(): readonly McpTask[] {
  return readJsonFile<readonly McpTask[]>(versionedPath("mcp", "tasks.json"));
}

export function loadProposalTasks(): readonly ProposalTask[] {
  return readJsonFile<readonly ProposalTask[]>(versionedPath("proposals", "tasks.json"));
}

export function loadGoldenSet(): GoldenSet {
  return readJsonFile<GoldenSet>(versionedPath("proposals", "golden_set.json"));
}

export function loadFluencyData(): FluencyData {
  return readJsonFile<FluencyData>(versionedPath("fluency", "tasks.json"));
}

export function loadSurvey(): Readonly<Record<string, unknown>> {
  return readJsonFile<Readonly<Record<string, unknown>>>(versionedPath("fluency", "survey.json"));
}

export function loadManifestSchema(): unknown {
  return readJsonFile<unknown>(versionedPath("manifest.schema.json"));
}
