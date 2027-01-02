import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  BENCHMARK_VERSION,
  benchmarkDataPath,
  benchmarkDataRelativePath,
  loadLexicalSpec,
  loadLexicalVectors,
  loadManifestSchema,
  REPO_ROOT,
} from "./data.ts";
import {
  DEFAULT_LEXICAL_CONSTANTS,
  buildStopwordSet,
  canonicalSpecChecksum,
  normalizeText,
  reducePlural,
  tokenMatchWeight,
  tokenize,
} from "./lint-lexical.ts";
import { generateManifestSchemaJson, runManifestSchema } from "./manifest-schema.ts";
import type { LexicalVector } from "./types.ts";
import { addError, isHex64, isRecord, isStringArray, type MutableValidation } from "./validation-types.ts";

const SPEC_FILE = benchmarkDataRelativePath("search", "lexical-spec.json");
const VECTORS_FILE = benchmarkDataRelativePath("search", "lexical-vectors.json");
const SCHEMA_FILE = benchmarkDataRelativePath("manifest.schema.json");
const EXPECTED_SOURCE_HASHES: Readonly<Record<string, string>> = {
  "src/core/text.ts": "d92aa86e1e0f1d8ffe04fc02b97df78c98b70a5441a89eb24277c502b9aa65ca",
  "src/core/stopwords.ts": "be15a5ab758a6d8473c9227350e94ce4800c3453a86d62a680826b421c1a3e7b",
};
const REQUIRED_STOPWORDS = ["norma", "normas", "reg", "regla", "reglas", "rule", "rules"];
const REQUIRED_VECTOR_IDS = [
  "vec-normalize-es-acento",
  "vec-normalize-es-nfd-combinada",
  "vec-tokens-stopwords-antes-de-plural",
  "vec-tokens-frase-es",
  "vec-tokens-frase-en",
  "vec-plural-facturas",
  "vec-plural-buses",
  "vec-plural-ciudades",
  "vec-plural-invoices",
  "vec-plural-policies",
  "vec-plural-statuses",
  "vec-plural-processes",
  "vec-plural-analisis-raw",
  "vec-tokens-analisis",
  "vec-weight-reg-regla",
  "vec-weight-reg-reglaa",
  "vec-weight-reg-reglaxx",
  "vec-weight-re-regla",
  "vec-weight-fact-factura",
  "vec-weight-fac-factura",
  "vec-weight-exacto",
  "vec-weight-prefijo-simetrico",
];

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (isRecord(value)) {
    const keys = Object.keys(value).toSorted();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function validateStopwordList(input: {
  readonly list: unknown;
  readonly name: string;
  readonly file: string;
  readonly errors: MutableValidation;
}): readonly string[] {
  if (!isStringArray(input.list) || input.list.length === 0) {
    addError(input.errors, input.file, input.name, "must be a non-empty string array");
    return [];
  }
  const unique = new Set(input.list);
  if (unique.size !== input.list.length) {
    addError(input.errors, input.file, input.name, "must not contain duplicates");
  }
  if (input.list.some((word) => word.trim() === "" || /\s/u.test(word))) {
    addError(input.errors, input.file, input.name, "stopwords must be single non-empty tokens");
  }
  return input.list;
}

export function validateLexicalSpec(errors: MutableValidation): readonly string[] {
  const spec = loadLexicalSpec();
  if (spec.schema_version !== 1) {
    addError(errors, SPEC_FILE, "schema_version", "must be 1");
  }
  if (JSON.stringify(spec.constants) !== JSON.stringify(DEFAULT_LEXICAL_CONSTANTS)) {
    addError(errors, SPEC_FILE, "constants", "must equal production constants");
    return [];
  }
  validateStopwordList({ list: spec.stopwords_es, name: "stopwords_es", file: SPEC_FILE, errors });
  validateStopwordList({ list: spec.stopwords_en, name: "stopwords_en", file: SPEC_FILE, errors });
  const combined = new Set([...(spec.stopwords_es ?? []), ...(spec.stopwords_en ?? [])]);
  for (const word of REQUIRED_STOPWORDS) {
    if (!combined.has(word)) {
      addError(errors, SPEC_FILE, "stopwords", `missing required stopword ${word}`);
    }
  }
  const sources = spec.source_sha256;
  if (!isRecord(sources) || Object.keys(sources).length !== Object.keys(EXPECTED_SOURCE_HASHES).length) {
    addError(errors, SPEC_FILE, "source_sha256", "must contain the two production source hashes");
  } else {
    for (const [path, expected] of Object.entries(EXPECTED_SOURCE_HASHES)) {
      if (sources[path] !== expected) {
        addError(errors, SPEC_FILE, `source_sha256.${path}`, "does not match production source hash");
      }
    }
  }
  if (isHex64(spec.spec_sha256)) {
    const rest = { ...spec };
    delete (rest as { spec_sha256?: string }).spec_sha256;
    const recomputed = canonicalSpecChecksum(rest);
    if (recomputed !== spec.spec_sha256) {
      addError(errors, SPEC_FILE, "spec_sha256", "checksum does not match canonical content");
    }
  } else {
    addError(errors, SPEC_FILE, "spec_sha256", "must be a 64-character hex digest");
  }
  return [...combined];
}

function expectedMatches(vector: LexicalVector, stopwords: ReadonlySet<string>): string | null {
  if (vector.op === "normalize") {
    if (typeof vector.input !== "string") {
      return "normalize vector requires input";
    }
    return normalizeText(vector.input) === vector.expected ? null : "normalize result mismatch";
  }
  if (vector.op === "tokens") {
    if (typeof vector.input !== "string" || !Array.isArray(vector.expected)) {
      return "tokens vector requires input and array expected";
    }
    return JSON.stringify(tokenize(vector.input, stopwords)) === JSON.stringify(vector.expected)
      ? null
      : "tokens result mismatch";
  }
  if (vector.op === "reducePlural") {
    if (typeof vector.input !== "string") {
      return "reducePlural vector requires input";
    }
    return reducePlural(vector.input) === vector.expected ? null : "reducePlural result mismatch";
  }
  if (typeof vector.query !== "string" || typeof vector.document !== "string") {
    return "weight vector requires query and document";
  }
  return tokenMatchWeight(vector.query, vector.document) === vector.expected
    ? null
    : "tokenMatchWeight result mismatch";
}

export function validateLexicalVectors(errors: MutableValidation): void {
  const spec = loadLexicalSpec();
  const stopwords = buildStopwordSet(spec);
  const vectorsFile = loadLexicalVectors();
  if (vectorsFile.schema_version !== 1) {
    addError(errors, VECTORS_FILE, "schema_version", "must be 1");
  }
  const ids = new Set<string>();
  for (const [index, vector] of vectorsFile.vectors.entries()) {
    const base = `vectors[${String(index)}]`;
    if (typeof vector.id !== "string" || vector.id === "") {
      addError(errors, VECTORS_FILE, base, "vector id is required");
      continue;
    }
    if (ids.has(vector.id)) {
      addError(errors, VECTORS_FILE, base, `duplicate vector id ${vector.id}`);
    }
    ids.add(vector.id);
    if (!["normalize", "tokens", "reducePlural", "weight"].includes(vector.op)) {
      addError(errors, VECTORS_FILE, base, `unsupported vector op ${String(vector.op)}`);
      continue;
    }
    const mismatch = expectedMatches(vector, stopwords);
    if (mismatch !== null) {
      addError(errors, VECTORS_FILE, `${base}(${vector.id})`, mismatch);
    }
  }
  for (const required of REQUIRED_VECTOR_IDS) {
    if (!ids.has(required)) {
      addError(errors, VECTORS_FILE, "vectors", `missing required vector ${required}`);
    }
  }
  errors.counts["lexical_vectors"] = vectorsFile.vectors.length;
}

export function sampleValidManifest(): Record<string, unknown> {
  const hash64 = "b".repeat(64);
  return {
    schema_version: 1,
    run_id: "dev-search-sample",
    eval_version: BENCHMARK_VERSION,
    block: "search",
    mode: "full",
    evidence_eligible: false,
    dev: true,
    dataset_split: "dev",
    simulated_user: false,
    date_started: "2027-01-01T00:00:00.000Z",
    date_finished: "2027-01-01T00:00:01.000Z",
    operator: "harness-test",
    snapshot_id: null,
    git_commit: "a".repeat(40),
    git_tree: "c".repeat(40),
    git_dirty: false,
    binary_source: "dev",
    binary_name: "norma.cjs",
    binary_sha256: hash64,
    binary_size_bytes: 1,
    binary_version: "norma 0.1.1",
    os: "Linux",
    arch: "x64",
    node_version: "v24.18.0",
    harness_node_version: "24.18.0",
    dataset_sha256: { "benchmarks/README.md": hash64 },
    rubric_sha256: {},
    harness_sha256: { "scripts/benchmark.mjs": hash64 },
    overlays: [],
    seed: null,
    repetitions: 1,
    result_files: ["results.json"],
    report_path: "report.md",
    limitations: ["dev pilot only"],
    status: "completed",
    error: null,
    models: [],
    dsh: null,
    gate: { pass: true, failures: [] },
    counts: { queries: 1 },
  };
}

export function validateManifestSchema(errors: MutableValidation): void {
  const absolute = benchmarkDataPath(SCHEMA_FILE);
  if (!existsSync(absolute)) {
    addError(errors, SCHEMA_FILE, "", "manifest.schema.json is missing");
    return;
  }
  const stored = loadManifestSchema();
  const generated = generateManifestSchemaJson();
  if (canonicalJson(stored) !== canonicalJson(generated)) {
    addError(errors, SCHEMA_FILE, "", "manifest.schema.json is out of parity with zod schema");
  }
  const validSample = sampleValidManifest();
  if (!runManifestSchema.safeParse(validSample).success) {
    addError(errors, SCHEMA_FILE, "", "zod validator rejects the synthetic valid manifest");
  }
  const invalidSamples: readonly Record<string, unknown>[] = [
    { ...validSample, simulated_user: true },
    { ...validSample, dev: false, dataset_split: "all", binary_source: "snapshot", snapshot_id: null },
    { ...validSample, evidence_eligible: true },
    { ...validSample, dataset_sha256: {} },
    { ...validSample, block: "search", models: [{ provider: "x" }] },
  ];
  for (const sample of invalidSamples) {
    if (runManifestSchema.safeParse(sample).success) {
      addError(errors, SCHEMA_FILE, "", "zod validator accepts an invalid manifest sample");
    }
  }
  errors.counts["manifest_schema_parity"] = 1;
}

export function findReadmePath(): string {
  return join(REPO_ROOT, "benchmarks", "README.md");
}
