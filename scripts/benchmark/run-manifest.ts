import os from "node:os";
import { join } from "node:path";

import { BENCHMARK_VERSION, benchmarkDataRelativePath, REPO_ROOT } from "./data.ts";
import { environmentError } from "./errors.ts";
import { movePath, sha256File, writeJsonFile, writeTextFile } from "./files.ts";
import { runManifestSchema, type RunManifest } from "./manifest-schema.ts";
import { generateReportMarkdown } from "./report.ts";
import type { DeterministicRunOptions, RunExecution } from "./run-deterministic-support.ts";
import { computeDatasetHashes, computeHarnessHashes, gitCommitAndTree } from "./snapshots.ts";
import type { OverlayEntry } from "./types.ts";

export const PROPOSAL_RUBRIC = benchmarkDataRelativePath("rubrics", "proposal-language.md");

export interface ManifestInput {
  readonly options: DeterministicRunOptions;
  readonly execution: RunExecution;
  readonly runId: string;
  readonly mode: "full" | "golden_only";
  readonly evidenceEligible: boolean;
  readonly datasetSplit: "all" | "dev";
  readonly limitations: readonly string[];
  readonly gate: { readonly pass: boolean; readonly failures: readonly string[] };
  readonly counts: Readonly<Record<string, number>>;
  readonly seed: number | null;
  readonly repetitions: number;
  readonly rubricSha256: Readonly<Record<string, string>>;
  readonly overlays: readonly OverlayEntry[];
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly status: "completed" | "failed";
  readonly error: string | null;
}

function manifestRuntime(input: ManifestInput, git: ReturnType<typeof gitCommitAndTree>): Record<string, unknown> {
  return {
    schema_version: 1,
    run_id: input.runId,
    eval_version: BENCHMARK_VERSION,
    block: input.options.block,
    mode: input.mode,
    evidence_eligible: input.evidenceEligible,
    dev: input.options.dev,
    dataset_split: input.datasetSplit,
    simulated_user: false,
    date_started: input.startedAt,
    date_finished: input.finishedAt,
    operator: input.options.operator ?? "norma-benchmark-harness",
    snapshot_id: input.execution.snapshotId,
    git_commit: git.commit,
    git_tree: git.tree,
    git_dirty: git.dirty,
    binary_source: input.execution.binarySource,
    binary_name: input.execution.binaryName,
    binary_sha256: input.execution.binarySha256,
    binary_size_bytes: input.execution.binarySizeBytes,
    binary_version: input.execution.binaryVersion,
    os: os.type(),
    arch: os.arch(),
    node_version: process.version,
    harness_node_version: process.version.slice(1),
    dataset_sha256: computeDatasetHashes(),
    rubric_sha256: input.rubricSha256,
    harness_sha256: computeHarnessHashes(),
  };
}

function manifestRunDetails(input: ManifestInput): Record<string, unknown> {
  return {
    overlays: input.overlays,
    seed: input.seed,
    repetitions: input.repetitions,
    result_files: ["manifest.json", "results.json", "report.md"],
    report_path: "report.md",
    limitations: input.limitations,
    status: input.status,
    error: input.error,
    models: [],
    dsh: null,
    gate: input.gate,
    counts: input.counts,
  };
}

export function buildManifest(
  input: ManifestInput,
  git: ReturnType<typeof gitCommitAndTree> = gitCommitAndTree(),
): RunManifest {
  if (git.dirty) {
    throw environmentError("manifest_dirty_tree", "A manifest cannot be built from a dirty git working tree");
  }
  const candidate = { ...manifestRuntime(input, git), ...manifestRunDetails(input) };
  const parsed = runManifestSchema.safeParse(candidate);
  if (!parsed.success) {
    throw environmentError("manifest_invalid", "Generated manifest failed schema validation", {
      issues: parsed.error.issues.map((issue) => issue.message),
    });
  }
  return parsed.data;
}

export function publishStaging(input: {
  readonly staging: string;
  readonly runDir: string;
  readonly manifest: RunManifest;
  readonly results: unknown;
}): void {
  writeJsonFile(join(input.staging, "manifest.json"), input.manifest);
  writeJsonFile(join(input.staging, "results.json"), input.results);
  writeTextFile(
    join(input.staging, "report.md"),
    generateReportMarkdown({ manifest: input.manifest, results: input.results }),
  );
  movePath(input.staging, input.runDir);
}

export function rubricHashesForMode(mode: "full" | "golden_only"): Record<string, string> {
  if (mode !== "golden_only") {
    return {};
  }
  return { [PROPOSAL_RUBRIC]: sha256File(join(REPO_ROOT, PROPOSAL_RUBRIC)) };
}

export function buildFailedManifest(input: {
  readonly options: DeterministicRunOptions;
  readonly execution: RunExecution;
  readonly runId: string;
  readonly mode: "full" | "golden_only";
  readonly startedAt: string;
  readonly message: string;
}): RunManifest {
  const datasetSplit: "all" | "dev" = input.options.dev && input.options.block === "search" ? "dev" : "all";
  return buildManifest({
    options: input.options,
    execution: input.execution,
    runId: input.runId,
    mode: input.mode,
    evidenceEligible: false,
    datasetSplit,
    limitations: ["Run failed before completion; evidence_eligible is false."],
    gate: { pass: false, failures: [input.message] },
    counts: {},
    seed: input.options.block === "search" ? 20270101 : null,
    repetitions: input.options.block === "proposal-language" ? 1 : 3,
    rubricSha256: rubricHashesForMode(input.mode),
    overlays: [],
    startedAt: input.startedAt,
    finishedAt: new Date().toISOString(),
    status: "failed",
    error: input.message,
  });
}
