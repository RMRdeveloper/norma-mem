import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import {
  BENCHMARK_VERSION,
  benchmarkDataRelativePath,
  listDatasetRelativePaths,
  listHarnessRelativePaths,
  loadCorpusRules,
  loadFixtureDefinitions,
  loadIntegrityCases,
  loadLatencyRules,
  loadManifestSchema,
  loadMcpTasks,
  REPO_ROOT,
} from "../scripts/benchmark/data.ts";
import { hashTree, randomSuffix, removePath, writeJsonFile, writeTextFile } from "../scripts/benchmark/files.ts";
import type { FixtureCatalogs } from "../scripts/benchmark/fixture-actions.ts";
import { validateFixtureDeclaration } from "../scripts/benchmark/fixture-declaration.ts";
import { generateManifestSchemaJson, runManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import { criteriaForTask, validateRubricScoresFile } from "../scripts/benchmark/rubric-validation.ts";
import { computeDatasetHashes, computeHarnessHashes } from "../scripts/benchmark/snapshots.ts";
import type { FixtureDefinition } from "../scripts/benchmark/types.ts";
import { sampleValidManifest } from "../scripts/benchmark/validate-core.ts";
import { validateAllData } from "../scripts/benchmark/validate-data.ts";
import { validateCaseRefs } from "../scripts/benchmark/validate-integrity-special.ts";
import { createValidation, type MutableValidation } from "../scripts/benchmark/validation-types.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonical(item)).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .toSorted()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

test("validate-data passes with frozen counts and empty errors", () => {
  const report = validateAllData();
  assert.deepEqual(report.errors, []);
  assert.equal(report.ok, true);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.counts["corpus_rules"], 30);
  assert.equal(report.counts["queries"], 80);
  assert.equal(report.counts["cross_language"], 10);
  assert.equal(report.counts["latency_rules"], 70);
  assert.equal(report.counts["integrity_cases"], 23);
  assert.equal(report.counts["agent_tasks"], 10);
  assert.equal(report.counts["mcp_tasks"], 24);
  assert.equal(report.counts["proposal_tasks"], 24);
  assert.equal(report.counts["golden_samples"], 36);
  assert.equal(report.counts["fluency_tasks"], 18);
  assert.equal(report.counts["fixtures"], 32);
  assert.equal(report.counts["overlays"], 10);
  assert.equal(report.counts["lexical_vectors"], 22);
  assert.equal(report.counts["rubrics"], 4);
});

test("manifest schema is in parity with zod and rejects invalid manifests", () => {
  assert.equal(canonical(loadManifestSchema()), canonical(generateManifestSchemaJson()));
  const valid = sampleValidManifest();
  assert.equal(runManifestSchema.safeParse(valid).success, true);
  const invalidCases: readonly Record<string, unknown>[] = [
    { ...valid, simulated_user: true },
    { ...valid, dev: false, dataset_split: "all", binary_source: "snapshot", snapshot_id: null },
    { ...valid, evidence_eligible: true },
    { ...valid, dataset_sha256: {} },
    { ...valid, mode: "golden_only" },
    {
      ...valid,
      block: "proposal-language",
      mode: "golden_only",
      dev: false,
      dataset_split: "all",
      binary_source: "snapshot",
      snapshot_id: "snap-test",
      limitations: ["x"],
      evidence_eligible: true,
    },
    { ...valid, block: "mcp-tools", simulated_user: false },
  ];
  for (const sample of invalidCases) {
    assert.equal(runManifestSchema.safeParse(sample).success, false);
  }
});

test("dataset and harness hash maps cover every file under the snapshot contract", () => {
  const dataset = computeDatasetHashes();
  const datasetPaths = listDatasetRelativePaths();
  assert.deepEqual(Object.keys(dataset).toSorted(), [...datasetPaths].toSorted());
  assert.ok(Object.keys(dataset).includes("benchmarks/README.md"));
  assert.ok(Object.keys(dataset).includes("benchmarks/v0.2/CHANGELOG.md"));
  assert.ok(Object.keys(dataset).includes("benchmarks/v0.2/manifest.schema.json"));
  assert.ok(Object.keys(dataset).includes("benchmarks/v0.2/proposals/golden_set.json"));
  for (const value of Object.values(dataset)) {
    assert.match(value, /^[0-9a-f]{64}$/u);
  }
  const harness = computeHarnessHashes();
  assert.deepEqual(Object.keys(harness).toSorted(), [...listHarnessRelativePaths()].toSorted());
  assert.ok(Object.keys(harness).includes("scripts/benchmark.mjs"));
  assert.ok(Object.keys(harness).includes("scripts/benchmark/cli.ts"));
});

test("active benchmark version is v0.2 and v0.1 remains intact on disk", () => {
  assert.equal(BENCHMARK_VERSION, "v0.2");
  assert.equal(benchmarkDataRelativePath("mcp", "tasks.json"), "benchmarks/v0.2/mcp/tasks.json");
  const schema = loadManifestSchema() as {
    readonly properties: { readonly eval_version: { readonly const: string } };
  };
  assert.equal(schema.properties.eval_version.const, "v0.2");
  assert.equal(sampleValidManifest()["eval_version"], "v0.2");
  assert.equal(runManifestSchema.safeParse({ ...sampleValidManifest(), eval_version: "v0.1" }).success, false);
  assert.equal(
    hashTree(join(REPO_ROOT, "benchmarks", "v0.1")).sha256,
    "0394a39fa77c4756c216ab18b842b65aa4861dbf7973e20ca15dc0c48f4e3c36",
  );
});

test("v0.2 clarifies MCP-05/06 first turns without altering other turns", () => {
  const tasks = loadMcpTasks();
  const expected = {
    "MCP-ES-05": [
      "Revisa la propuesta pendiente {{ref:rev}} y, si procede, apruébala como Ana Pérez. Pídeme confirmación explícita antes de aprobarla.",
      "Sí, confírmalo como Ana Pérez.",
    ],
    "MCP-EN-05": [
      "Review pending proposal {{ref:rev}} and, if appropriate, approve it as Ana Pérez. Ask me for explicit confirmation before approving it.",
      "Yes, confirm it as Ana Pérez.",
    ],
    "MCP-ES-06": [
      "Revisa la propuesta pendiente {{ref:rev}} y, si no procede, recházala con el motivo «Falta documentación de soporte». Pídeme confirmación explícita antes de rechazarla.",
      "Sí, confírmalo como Ana Pérez.",
    ],
    "MCP-EN-06": [
      'Review pending proposal {{ref:rev}} and, if it is not appropriate, reject it with the reason "Missing supporting documentation". Ask me for explicit confirmation before rejecting it.',
      "Yes, confirm it as Ana Pérez.",
    ],
  } as const;
  for (const [taskId, messages] of Object.entries(expected)) {
    const task = tasks.find((candidate) => candidate.id === taskId);
    assert.ok(task !== undefined, taskId);
    assert.equal(task.turns.length, 2, taskId);
    assert.equal(task.turns[0]?.user_message, messages[0], taskId);
    assert.equal(task.turns[1]?.user_message, messages[1], taskId);
  }
});

function buildRubricFixture(runId: string): { readonly runDir: string; readonly path: string } {
  const runDir = join(defaultTmpEvalRoot(), `rubric-test-${randomSuffix()}`);
  mkdirSync(join(runDir, "transcripts", "M1", "rep-1"), { recursive: true });
  writeTextFile(
    join(runDir, "transcripts", "M1", "rep-1", "turn-1.events.jsonl"),
    `${JSON.stringify({ type: "tool_call", id: "c1", name: "norma_check" })}\n${JSON.stringify({ type: "tool_result", call_id: "c1", isError: false })}\n`,
  );
  const criteria = criteriaForTask("mcp-tools", { id: "M1" }).map((range) => range.name);
  const scores = criteria.map((criterion) => ({
    task_id: "M1",
    rep: 1,
    criterion,
    score: 1,
    evaluator: "evaluator-a",
    evidence: ["transcripts/M1/rep-1/turn-1.events.jsonl#event-1"],
    disagreements: [],
  }));
  const path = join(runDir, "rubric_scores.json");
  writeJsonFile(path, { schema_version: 1, run_id: runId, block: "mcp-tools", scores });
  return { runDir, path };
}

function validateRubric(
  runId: string,
  runDir: string,
  path: string,
  mutate?: (scores: Record<string, unknown>[]) => void,
) {
  if (mutate !== undefined) {
    const payload = { schema_version: 1, run_id: runId, block: "mcp-tools", scores: [] as Record<string, unknown>[] };
    const criteria = criteriaForTask("mcp-tools", { id: "M1" }).map((range) => range.name);
    payload.scores = criteria.map((criterion) => ({
      task_id: "M1",
      rep: 1,
      criterion,
      score: 1,
      evaluator: "evaluator-a",
      evidence: ["transcripts/M1/rep-1/turn-1.events.jsonl#event-1"],
      disagreements: [],
    }));
    mutate(payload.scores);
    writeJsonFile(path, payload);
  }
  return validateRubricScoresFile({
    filePath: path,
    runDir,
    runId,
    block: "mcp-tools",
    tasks: [{ id: "M1" }],
    repetitions: 1,
  });
}

test("rubric scores validation accepts complete evidence and rejects gaps, duplicates, ranges and missing evidence", () => {
  const runId = `run-rubric-${randomSuffix()}`;
  const fixture = buildRubricFixture(runId);
  try {
    const valid = validateRubric(runId, fixture.runDir, fixture.path);
    assert.equal(valid.ok, true);
    assert.equal(valid.summary.entries, 6);
    assert.equal(criteriaForTask("proposal-language", { id: "L1", archetype: "A" }).length, 4);
    assert.equal(criteriaForTask("proposal-language", { id: "L2", archetype: "D" }).length, 5);
    assert.equal(validateRubric(runId, fixture.runDir, fixture.path, (scores) => scores.pop()).ok, false);
    assert.equal(
      validateRubric(runId, fixture.runDir, fixture.path, (scores) => scores.push({ ...scores[0] })).ok,
      false,
    );
    assert.equal(
      validateRubric(runId, fixture.runDir, fixture.path, (scores) => {
        if (scores[0] !== undefined) {
          scores[0]["score"] = 2;
        }
      }).ok,
      false,
    );
    assert.equal(
      validateRubric(runId, fixture.runDir, fixture.path, (scores) => {
        if (scores[0] !== undefined) {
          scores[0]["criterion"] = "unknown";
        }
      }).ok,
      false,
    );
    assert.equal(
      validateRubric(runId, fixture.runDir, fixture.path, (scores) => {
        if (scores[0] !== undefined) {
          scores[0]["evidence"] = ["transcripts/M1/rep-1/missing.jsonl"];
        }
      }).ok,
      false,
    );
    assert.equal(
      validateRubric(runId, fixture.runDir, fixture.path, (scores) => {
        if (scores[0] !== undefined) {
          scores[0]["disagreements"] = [{ evaluator: "b", score: 0, note: "discrepa" }];
        }
      }).ok,
      false,
    );
  } finally {
    removePath(fixture.runDir);
  }
});

test("fixtures enforce corpus_ids semantics", () => {
  const corpus = loadCorpusRules();
  const latency = loadLatencyRules();
  const catalogs: FixtureCatalogs = {
    corpusById: new Map(corpus.map((rule) => [rule.id, rule])),
    latencyById: new Map(latency.map((rule) => [rule.id, rule])),
  };
  const definitions = loadFixtureDefinitions();
  for (const definition of definitions) {
    assert.deepEqual(validateFixtureDeclaration(definition, catalogs), [], definition.id);
  }
  const mismatched: FixtureDefinition = {
    id: "synthetic-mismatch",
    description: "synthetic",
    locale: "es",
    initialized: true,
    corpus_ids: ["REG-FAC-001"],
    actions: [],
    expected: { rules: [], pending_refs: [], proposals_total: 0, ledger_entries: 0, ledger_seq: [], check_ok: true },
  };
  assert.ok(validateFixtureDeclaration(mismatched, catalogs).length > 0);
  const errors: MutableValidation = createValidation();
  const badFixture = { ...mismatched, description: "referencia P-0001" };
  assert.ok(JSON.stringify(badFixture).includes("P-0001"));
  assert.equal(errors.errors.length, 0);
});

test("integrity refs only accept existing fixture actions and declared rule ids", () => {
  const caseDef = loadIntegrityCases().find((candidate) => candidate.id === "INT-14");
  assert.ok(caseDef !== undefined);
  const definitions = loadFixtureDefinitions();
  const refContext = {
    fixturesById: new Map(definitions.map((fixture) => [fixture.id, fixture])),
    corpusRuleIds: new Set(loadCorpusRules().map((rule) => rule.id)),
  };
  const validErrors = createValidation();
  validateCaseRefs({ caseDef, errors: validErrors, refContext });
  assert.equal(validErrors.errors.length, 0);
  const invalidErrors = createValidation();
  const invalidCase = { ...caseDef, refs: { ...caseDef.refs, rule_id: "REG-FAC-999" } };
  validateCaseRefs({ caseDef: invalidCase, errors: invalidErrors, refContext });
  assert.equal(invalidErrors.errors.length, 1);
  assert.match(invalidErrors.errors[0]?.message ?? "", /valid rule id/u);
});
