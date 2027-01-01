import os from "node:os";
import { join, resolve } from "node:path";

import { BinaryVerifier, createDevBinary, createSnapshotBinary } from "./binary.ts";
import type { BinarySpec } from "./binary.ts";
import { REPO_ROOT } from "./data.ts";
import { environmentError, usageError } from "./errors.ts";
import { movePath, randomSuffix, sha256File, writeJsonFile, writeTextFile } from "./files.ts";
import { runManifestSchema, type RunManifest } from "./manifest-schema.ts";
import { generateReportMarkdown } from "./report.ts";
import {
  computeDatasetHashes,
  computeHarnessHashes,
  gitCommitAndTree,
  snapshotDirFor,
  verifySnapshot,
} from "./snapshots.ts";
import type { OverlayEntry } from "./types.ts";
import { assertDevRunsDir } from "./workspace-guard.ts";

export const PROPOSAL_RUBRIC = "benchmarks/v0.1/rubrics/proposal-language.md";

export interface DeterministicRunOptions {
  readonly block: "search" | "integrity" | "proposal-language";
  readonly dev: boolean;
  readonly goldenOnly: boolean;
  readonly snapshotId?: string;
  readonly binaryArg?: string;
  readonly runsDir?: string;
  readonly runId?: string;
  readonly operator?: string;
}

export interface RunExecution {
  readonly mode: "dev" | "official";
  readonly runsDir: string;
  readonly snapshotId: string | null;
  readonly binarySource: "dev" | "snapshot";
  readonly binaryName: string;
  readonly binarySha256: string;
  readonly binarySizeBytes: number;
  readonly binaryVersion: string;
  readonly binaryPath: string;
  readonly prefixArgs: readonly string[];
  readonly verifier: BinaryVerifier;
}

function resolveRunsDir(options: DeterministicRunOptions): string {
  if (options.dev) {
    return assertDevRunsDir(options.runsDir);
  }
  return resolve(options.runsDir ?? join(REPO_ROOT, "benchmarks", "runs"));
}

function devExecution(options: DeterministicRunOptions): RunExecution {
  const runsDir = resolveRunsDir(options);
  const binary = createDevBinary(options.binaryArg);
  return {
    mode: "dev",
    runsDir,
    snapshotId: options.snapshotId ?? null,
    binarySource: "dev",
    binaryName: binary.name,
    binarySha256: binary.sha256,
    binarySizeBytes: binary.sizeBytes,
    binaryVersion: binary.version,
    binaryPath: binary.binaryPath,
    prefixArgs: binary.prefixArgs,
    verifier: new BinaryVerifier(),
  };
}

function officialExecution(options: DeterministicRunOptions): RunExecution {
  if (options.binaryArg !== undefined) {
    throw usageError("--binary is only valid with --dev");
  }
  if (options.snapshotId === undefined) {
    throw usageError(
      options.goldenOnly ? "--golden-only requires --snapshot-id" : "--snapshot-id is required in official mode",
    );
  }
  const runsDir = resolveRunsDir(options);
  const snapshotDir = snapshotDirFor(runsDir, options.snapshotId);
  verifySnapshot(snapshotDir);
  const binary = createSnapshotBinary(snapshotDir);
  return {
    mode: "official",
    runsDir,
    snapshotId: options.snapshotId,
    binarySource: "snapshot",
    binaryName: binary.name,
    binarySha256: binary.sha256,
    binarySizeBytes: binary.sizeBytes,
    binaryVersion: binary.version,
    binaryPath: binary.binaryPath,
    prefixArgs: binary.prefixArgs,
    verifier: new BinaryVerifier(),
  };
}

export function resolveExecution(options: DeterministicRunOptions): RunExecution {
  if (options.block === "proposal-language" && !options.goldenOnly) {
    throw usageError("run --block proposal-language requires --golden-only");
  }
  if (options.goldenOnly) {
    if (options.block !== "proposal-language") {
      throw usageError("--golden-only is only valid with --block proposal-language");
    }
    if (options.dev) {
      throw usageError("--golden-only cannot be combined with --dev");
    }
    return officialExecution(options);
  }
  return options.dev ? devExecution(options) : officialExecution(options);
}

export function buildBinarySpec(execution: RunExecution): BinarySpec {
  return {
    source: execution.binarySource,
    name: execution.binaryName,
    execPath: execution.binarySource === "snapshot" ? execution.binaryPath : process.execPath,
    prefixArgs: execution.prefixArgs,
    binaryPath: execution.binaryPath,
    binaryPathRecord: execution.binaryName,
    sha256: execution.binarySha256,
    sizeBytes: execution.binarySizeBytes,
    version: execution.binaryVersion,
  };
}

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
    eval_version: "v0.1",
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
    git_dirty: false,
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

export function buildManifest(input: ManifestInput): RunManifest {
  const git = gitCommitAndTree();
  const candidate = { ...manifestRuntime(input, git), ...manifestRunDetails(input) };
  const parsed = runManifestSchema.safeParse(candidate);
  if (!parsed.success) {
    throw environmentError("manifest_invalid", "Generated manifest failed schema validation", {
      issues: parsed.error.issues.map((issue) => issue.message),
    });
  }
  return parsed.data;
}

export function defaultRunId(block: string, dev: boolean, goldenOnly: boolean): string {
  const stamp = new Date().toISOString().replaceAll(/[^0-9TZ]/gu, "");
  const suffix = goldenOnly ? "golden" : dev ? "dev" : "official";
  return `${block}-${suffix}-${stamp}-${randomSuffix(2)}`;
}

export function publishStaging(input: {
  readonly staging: string;
  readonly runDir: string;
  readonly manifest: RunManifest;
  readonly results: Readonly<Record<string, unknown>>;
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

export interface ShapedResult {
  readonly gate: { readonly pass: boolean; readonly failures: readonly string[] };
  readonly counts: Record<string, number>;
  readonly limitations: readonly string[];
  readonly results: Readonly<Record<string, unknown>>;
}

export function shapeBlockResult(result: Record<string, unknown>): ShapedResult {
  const gateRaw = result["gate"];
  const gate =
    typeof gateRaw === "object" && gateRaw !== null && Array.isArray((gateRaw as Record<string, unknown>)["failures"])
      ? (gateRaw as { readonly pass: boolean; readonly failures: readonly string[] })
      : { pass: true, failures: [] };
  const countsRaw = result["counts"];
  const counts = typeof countsRaw === "object" && countsRaw !== null ? (countsRaw as Record<string, number>) : {};
  const limitationsRaw = result["limitations"];
  const limitations = Array.isArray(limitationsRaw) ? (limitationsRaw as readonly string[]) : [];
  return { gate, counts, limitations, results: result };
}
