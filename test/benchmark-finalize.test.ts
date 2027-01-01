import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { REPO_ROOT } from "../scripts/benchmark/data.ts";
import { overlayEntries } from "../scripts/benchmark/dsh-overlays.ts";
import {
  ensureDir,
  randomSuffix,
  removePath,
  sha256File,
  writeJsonFile,
  writeTextFile,
} from "../scripts/benchmark/files.ts";
import { finalizeDsh } from "../scripts/benchmark/finalize.ts";
import { criteriaForTask } from "../scripts/benchmark/rubric-validation.ts";
import { computeDatasetHashes, computeHarnessHashes, gitCommitAndTree } from "../scripts/benchmark/snapshots.ts";
import { archiveSanitizedTranscripts } from "../scripts/benchmark/transcripts.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";

function buildRubricScores(runDir: string, runId: string): { readonly path: string; readonly hash: string } {
  const criteria = criteriaForTask("mcp-tools", { id: "MCP-ES-02" }).map((range) => range.name);
  const scores = criteria.map((criterion) => ({
    task_id: "MCP-ES-02",
    rep: 1,
    criterion,
    score: 1,
    evaluator: "evaluator-a",
    evidence: ["transcripts/MCP-ES-02/rep-1/turn-1.events.jsonl#event-1"],
    disagreements: [],
  }));
  const path = join(runDir, "rubric_scores.json");
  writeJsonFile(path, { schema_version: 1, run_id: runId, block: "mcp-tools", scores });
  return { path, hash: sha256File(path) };
}

function writeTranscripts(runDir: string): void {
  const dir = join(runDir, "transcripts", "MCP-ES-02", "rep-1");
  ensureDir(dir);
  const events = [
    JSON.stringify({ type: "tool_call", id: "c1", name: "norma_check" }),
    JSON.stringify({ type: "tool_result", call_id: "c1", isError: false }),
    JSON.stringify({ type: "final", text: "contacto ana@example.invalid" }),
  ].join("\n");
  writeTextFile(join(dir, "turn-1.events.jsonl"), `${events}\n`);
  writeTextFile(join(dir, "turn-1.stderr"), "");
  writeTextFile(join(dir, "turn-1.final.txt"), "contacto ana@example.invalid\n");
}

function manifestHeader(
  runId: string,
  rubricHash: string,
  git: ReturnType<typeof gitCommitAndTree>,
): Record<string, unknown> {
  return {
    schema_version: 1,
    run_id: runId,
    eval_version: "v0.1",
    block: "mcp-tools",
    mode: "full",
    evidence_eligible: true,
    dev: false,
    dataset_split: "all",
    simulated_user: true,
    date_started: "2027-01-01T00:00:00.000Z",
    date_finished: "2027-01-01T00:01:00.000Z",
    operator: "test-operator",
    snapshot_id: "snap-test",
    git_commit: git.commit,
    git_tree: git.tree,
    git_dirty: false,
    binary_source: "snapshot",
    binary_name: "norma",
    binary_sha256: "a".repeat(64),
    binary_size_bytes: 1,
    binary_version: "norma 0.1.1",
    os: "Linux",
    arch: "x64",
    node_version: process.version,
    harness_node_version: process.version.slice(1),
    dataset_sha256: computeDatasetHashes(),
    rubric_sha256: {
      "benchmarks/v0.1/rubrics/mcp-tools.md": sha256File(join(REPO_ROOT, "benchmarks/v0.1/rubrics/mcp-tools.md")),
    },
    harness_sha256: computeHarnessHashes(),
    rubric_scores_file: "rubric_scores.json",
    rubric_scores_sha256: rubricHash,
  };
}

function manifestDshDetails(overlay: NonNullable<ReturnType<typeof overlayEntries>[number]>): Record<string, unknown> {
  const hash64 = "a".repeat(64);
  return {
    overlays: [overlay],
    overlay_id: overlay.overlay_id,
    patch_sha256: overlay.sha256,
    seed: null,
    repetitions: 1,
    result_files: ["manifest.json", "results.json", "report.md"],
    report_path: "report.md",
    limitations: [],
    status: "completed",
    error: null,
    models: [],
    dsh: { dsh_version: "0.4.0-rc.2", dsh_profile: "headless", models: [] },
    dsh_version: "0.4.0-rc.2",
    dsh_profile: "headless",
    session_ids: ["session-1"],
    locale: "es",
    model: {
      provider: "test",
      runtime: "test-runtime",
      id: "test-model",
      version: "1",
      quantization: "none",
      temperature: 0,
      seed: 1,
      host: "test-host",
      client: "dsh",
    },
    prompts_sha256: { "MCP-ES-02/rep-1": hash64 },
    instructions_sha256: { harness: hash64 },
    exposed_tools: ["mcp__norma__norma_check"],
    sanitization: { applied: true, rules: [], replacements_count: 0 },
    fixture_resolved: "fixture-resolved.json",
    prepared_tasks: [{ task_id: "MCP-ES-02" }],
    gate: { pass: true, failures: [] },
    counts: { tasks: 1 },
  };
}

function buildCompletedManifest(input: {
  readonly runId: string;
  readonly rubricHash: string;
}): Record<string, unknown> {
  const overlay = overlayEntries()[0];
  assert.ok(overlay !== undefined);
  const git = gitCommitAndTree();
  return { ...manifestHeader(input.runId, input.rubricHash, git), ...manifestDshDetails(overlay) };
}

test("finalize-dsh validates hashes, rubric and traces, sanitizes transcripts and writes final artifacts", () => {
  const runsDir = join(defaultTmpEvalRoot(), `test-finalize-runs-${randomSuffix()}`);
  const runId = "finalize-test-run";
  const runDir = join(runsDir, runId);
  try {
    ensureDir(runDir);
    writeTranscripts(runDir);
    const rubric = buildRubricScores(runDir, runId);
    const manifest = buildCompletedManifest({ runId, rubricHash: rubric.hash });
    writeJsonFile(join(runDir, "manifest.json"), manifest);
    const result = finalizeDsh({
      block: "mcp-tools",
      runId,
      transcripts: join(runDir, "transcripts"),
      rubricScores: rubric.path,
      runsDir,
    });
    assert.equal(result.manifest.status, "completed");
    assert.equal((result.manifest.sanitization?.replacements_count ?? 0) > 0, true);
    assert.equal(result.rubricSummary.entries, 6);
    assert.equal(result.results["rubric_scores_file"], "rubric_scores.json");
    assert.equal(result.results["gate"] !== undefined, true);
    assert.equal(existsSync(join(runDir, "results.json")), true);
    assert.equal(existsSync(join(runDir, "report.md")), true);
    const report = readFileSync(join(runDir, "report.md"), "utf8");
    assert.ok(report.includes("PASS"));
    const sanitized = readFileSync(join(runDir, "transcripts", "MCP-ES-02", "rep-1", "turn-1.events.jsonl"), "utf8");
    assert.equal(sanitized.includes("ana@example.invalid"), false);
    assert.ok(sanitized.includes("<email>"));
  } finally {
    removePath(runsDir);
  }
});

test("archiving sanitized transcripts removes obsolete destination files", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    writeTextFile(join(sourceRoot, "NUEVA", "rep-1", "turn-1.events.jsonl"), "hola\n");
    writeTextFile(join(destRoot, "OBSOLETA", "rep-1", "turn-1.events.jsonl"), "vieja\n");
    const archived = archiveSanitizedTranscripts({ sourceRoot, destRoot });
    assert.equal(existsSync(join(destRoot, "OBSOLETA", "rep-1", "turn-1.events.jsonl")), false);
    assert.equal(archived.fileCount, 1);
    assert.equal(archived.report.files["NUEVA/rep-1/turn-1.events.jsonl"] !== undefined, true);
    assert.equal(readFileSync(join(destRoot, "NUEVA", "rep-1", "turn-1.events.jsonl"), "utf8"), "hola\n");
  } finally {
    removePath(root);
  }
});
