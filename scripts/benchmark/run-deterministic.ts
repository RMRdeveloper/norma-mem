import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { loadGoldenSet } from "./data.ts";
import { environmentError, usageError } from "./errors.ts";
import { ensureDir, randomSuffix, removePath } from "./files.ts";
import { runIntegrityBlock } from "./integrity.ts";
import type { RunManifest } from "./manifest-schema.ts";
import {
  buildBinarySpec,
  buildFailedManifest,
  buildManifest,
  defaultRunId,
  publishStaging,
  resolveExecution,
  rubricHashesForMode,
  shapeBlockResult,
  type DeterministicRunOptions,
  type RunExecution,
} from "./run-deterministic-support.ts";
import { runGoldenOnly } from "./run-golden.ts";
import { runSearchBlock } from "./search-runner.ts";
import { computeDatasetHashes, computeHarnessHashes } from "./snapshots.ts";

export type { DeterministicRunOptions } from "./run-deterministic-support.ts";

const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/u;

export interface DeterministicRunResult {
  readonly exitCode: number;
  readonly runId: string;
  readonly runDir: string;
  readonly manifest: RunManifest;
  readonly results: Readonly<Record<string, unknown>>;
}

async function executeBlock(input: {
  readonly options: DeterministicRunOptions;
  readonly execution: RunExecution;
  readonly runId: string;
}): Promise<Record<string, unknown>> {
  const binary = buildBinarySpec(input.execution);
  const verifier = input.execution.verifier;
  if (input.options.block === "search") {
    return (await runSearchBlock({
      binary,
      verifier,
      runId: input.runId,
      dev: input.options.dev,
    })) as unknown as Record<string, unknown>;
  }
  if (input.options.block === "integrity") {
    return (await runIntegrityBlock({ binary, verifier, runId: input.runId })) as unknown as Record<string, unknown>;
  }
  return (await runGoldenOnly({
    binary,
    verifier,
    runId: input.runId,
    goldenSet: loadGoldenSet(),
  })) as unknown as Record<string, unknown>;
}

function publishFailure(input: {
  readonly options: DeterministicRunOptions;
  readonly execution: RunExecution;
  readonly runId: string;
  readonly runDir: string;
  readonly staging: string;
  readonly startedAt: string;
  readonly mode: "full" | "golden_only";
  readonly error: unknown;
}): void {
  const message = input.error instanceof Error ? input.error.message : String(input.error);
  try {
    const manifest = buildFailedManifest({
      options: input.options,
      execution: input.execution,
      runId: input.runId,
      mode: input.mode,
      startedAt: input.startedAt,
      message,
    });
    publishStaging({
      staging: input.staging,
      runDir: input.runDir,
      manifest,
      results: {
        block: input.options.block,
        run_id: input.runId,
        mode: input.mode,
        error: message,
        gate: manifest.gate,
        counts: {},
        limitations: manifest.limitations,
      },
    });
  } catch {
    removePath(input.staging);
  }
}

function checkDatasetStable(beforeDataset: string, beforeHarness: string): void {
  if (
    JSON.stringify(computeDatasetHashes()) !== beforeDataset ||
    JSON.stringify(computeHarnessHashes()) !== beforeHarness
  ) {
    throw environmentError("dataset_changed_during_run", "Dataset or harness hashes changed during run");
  }
}

function buildCompletedManifest(input: {
  readonly options: DeterministicRunOptions;
  readonly execution: RunExecution;
  readonly runId: string;
  readonly mode: "full" | "golden_only";
  readonly blockResult: Record<string, unknown>;
  readonly startedAt: string;
}): RunManifest {
  const shaped = shapeBlockResult(input.blockResult);
  const limitations =
    input.options.dev && shaped.limitations.length === 0
      ? ["Pilot run with development binary; evidence_eligible is false."]
      : shaped.limitations;
  return buildManifest({
    options: input.options,
    execution: input.execution,
    runId: input.runId,
    mode: input.mode,
    evidenceEligible: !input.options.dev && input.mode !== "golden_only",
    datasetSplit: input.options.dev && input.options.block === "search" ? "dev" : "all",
    limitations,
    gate: shaped.gate,
    counts: shaped.counts,
    seed: input.options.block === "search" ? 20270101 : null,
    repetitions: input.options.block === "proposal-language" ? 1 : 3,
    rubricSha256: rubricHashesForMode(input.mode),
    overlays: [],
    startedAt: input.startedAt,
    finishedAt: new Date().toISOString(),
    status: "completed",
    error: null,
  });
}

export async function runDeterministic(options: DeterministicRunOptions): Promise<DeterministicRunResult> {
  const execution = resolveExecution(options);
  const runId = options.runId ?? defaultRunId(options.block, options.dev, options.goldenOnly);
  if (!RUN_ID_PATTERN.test(runId)) {
    throw usageError("run-id does not match allowed pattern [A-Za-z0-9][A-Za-z0-9._-]{2,80}");
  }
  const runDir = join(execution.runsDir, runId);
  if (existsSync(runDir)) {
    throw environmentError("run_id_exists", `Run directory already exists and cannot be overwritten: ${runId}`);
  }
  ensureDir(execution.runsDir);
  const staging = join(execution.runsDir, `.staging-${runId}-${randomSuffix()}`);
  mkdirSync(staging, { recursive: false });
  const startedAt = new Date().toISOString();
  const mode: "full" | "golden_only" = options.goldenOnly ? "golden_only" : "full";
  try {
    const beforeDataset = JSON.stringify(computeDatasetHashes());
    const beforeHarness = JSON.stringify(computeHarnessHashes());
    const blockResult = await executeBlock({ options, execution, runId });
    checkDatasetStable(beforeDataset, beforeHarness);
    const manifest = buildCompletedManifest({ options, execution, runId, mode, blockResult, startedAt });
    publishStaging({ staging, runDir, manifest, results: blockResult });
    return { exitCode: manifest.gate.pass ? 0 : 1, runId, runDir, manifest, results: blockResult };
  } catch (error) {
    publishFailure({ options, execution, runId, runDir, staging, startedAt, mode, error });
    throw error;
  }
}
