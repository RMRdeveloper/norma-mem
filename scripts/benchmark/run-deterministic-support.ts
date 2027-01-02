import { join, resolve } from "node:path";

import { BinaryVerifier, createDevBinary, createSnapshotBinary } from "./binary.ts";
import type { BinarySpec } from "./binary.ts";
import { REPO_ROOT } from "./data.ts";
import { environmentError, usageError } from "./errors.ts";
import { randomSuffix } from "./files.ts";
import type { IntegrityBlockResult } from "./integrity-types.ts";
import type { MasterManifest } from "./manifest-schema.ts";
import type { GoldenRunResult } from "./run-golden.ts";
import type { SearchBlockResult } from "./search-types.ts";
import { assertCleanSnapshotCheckout, snapshotDirFor, verifySnapshot } from "./snapshots.ts";
import { assertDevRunsDir } from "./workspace-guard.ts";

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
  readonly execPath: string;
  readonly prefixArgs: readonly string[];
  readonly verifier: BinaryVerifier;
  readonly masterManifest: MasterManifest | null;
  readonly snapshotDir: string | null;
}

export type DeterministicBlockResult = SearchBlockResult | IntegrityBlockResult | GoldenRunResult;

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
    execPath: binary.execPath,
    prefixArgs: binary.prefixArgs,
    verifier: new BinaryVerifier(),
    masterManifest: null,
    snapshotDir: null,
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
  const master = verifySnapshot(snapshotDir);
  assertCleanSnapshotCheckout(master);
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
    execPath: binary.execPath,
    prefixArgs: binary.prefixArgs,
    verifier: new BinaryVerifier(),
    masterManifest: master,
    snapshotDir,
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
    execPath: execution.execPath,
    prefixArgs: execution.prefixArgs,
    binaryPath: execution.binaryPath,
    binaryPathRecord: execution.binaryName,
    sha256: execution.binarySha256,
    sizeBytes: execution.binarySizeBytes,
    version: execution.binaryVersion,
  };
}

export function verifyOfficialExecutionState(execution: RunExecution): void {
  if (execution.mode !== "official") {
    return;
  }
  if (execution.snapshotId === null || execution.masterManifest === null || execution.snapshotDir === null) {
    throw environmentError("snapshot_missing", "Official execution requires a verified snapshot");
  }
  const master = verifySnapshot(execution.snapshotDir);
  if (
    master.git_commit !== execution.masterManifest.git_commit ||
    master.git_tree !== execution.masterManifest.git_tree
  ) {
    throw environmentError("snapshot_commit_mismatch", "Snapshot commit or tree changed during the run");
  }
  assertCleanSnapshotCheckout(master);
}

export function defaultRunId(block: string, dev: boolean, goldenOnly: boolean): string {
  const stamp = new Date().toISOString().replaceAll(/[^0-9TZ]/gu, "");
  const suffix = goldenOnly ? "golden" : dev ? "dev" : "official";
  return `${block}-${suffix}-${stamp}-${randomSuffix(2)}`;
}

export interface ShapedResult {
  readonly gate: { readonly pass: boolean; readonly failures: readonly string[] };
  readonly counts: Record<string, number>;
  readonly limitations: readonly string[];
}

export function shapeBlockResult(result: DeterministicBlockResult): ShapedResult {
  const counts: Readonly<Record<string, number>> = result.counts;
  const limitations = "limitations" in result ? result.limitations : [];
  return { gate: result.gate, counts: { ...counts }, limitations };
}
