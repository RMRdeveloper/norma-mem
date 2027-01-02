import assert from "node:assert/strict";
import { chmodSync, statSync } from "node:fs";
import { join } from "node:path";

import { BLOCK_RUBRICS } from "../scripts/benchmark/block-rubrics.ts";
import { REPO_ROOT } from "../scripts/benchmark/data.ts";
import { overlayEntries } from "../scripts/benchmark/dsh-overlays.ts";
import { buildTaskSources } from "../scripts/benchmark/dsh-prep-tasks.ts";
import { isBenchmarkError, type BenchmarkError } from "../scripts/benchmark/errors.ts";
import { ensureDir, sha256File, writeJsonFile, writeTextFile } from "../scripts/benchmark/files.ts";
import { masterManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import { computeDatasetHashes, computeHarnessHashes, gitCommitAndTree } from "../scripts/benchmark/snapshots.ts";
import { catalogTasksFor, repetitionsForBlock } from "../scripts/benchmark/task-matrix.ts";
import type { DshBlock, OverlayEntry } from "../scripts/benchmark/types.ts";
import { OTHER_MODEL_ID, TEST_MODEL, writeDshConfigFixture } from "./benchmark-dsh-config-fixture.test.ts";

export const HASH_A = "a".repeat(64);
export { OTHER_MODEL_ID, TEST_MODEL };

export interface SnapshotInfo {
  readonly snapshotId: string;
  readonly binaryName: string;
  readonly binarySha256: string;
  readonly binarySizeBytes: number;
  readonly git: ReturnType<typeof gitCommitAndTree>;
}

export interface PhysicalSnapshot extends SnapshotInfo {
  readonly snapshotDir: string;
}

export interface SnapshotFixtureOptions {
  readonly includeDshConfig?: boolean;
}

export function fakeSnapshotInfo(snapshotId: string): SnapshotInfo {
  return {
    snapshotId,
    binaryName: process.platform === "win32" ? "norma.exe" : "norma",
    binarySha256: HASH_A,
    binarySizeBytes: 1,
    git: gitCommitAndTree(),
  };
}

interface SnapshotFixtureInput {
  readonly runsDir: string;
  readonly snapshotId: string;
  readonly binaryScript: string;
  readonly includeDshConfig: boolean;
}

const POSIX_VERSION_SCRIPT = '#!/bin/sh\nif [ "$1" = "--version" ]; then echo "norma 0.1.1"; fi\n';

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\"'\"'")}'`;
}

function writeSnapshotFixture(input: SnapshotFixtureInput): PhysicalSnapshot {
  const git = gitCommitAndTree();
  const snapshotDir = join(input.runsDir, "_snapshots", input.snapshotId);
  ensureDir(join(snapshotDir, "bin"));
  const binaryName = process.platform === "win32" ? "norma.exe" : "norma";
  const binaryPath = join(snapshotDir, "bin", binaryName);
  writeTextFile(binaryPath, input.binaryScript);
  chmodSync(binaryPath, 0o755);
  const master = masterManifestSchema.parse({
    schema_version: 1,
    snapshot_id: input.snapshotId,
    created_at: "2027-01-01T00:00:00.000Z",
    eval_version: "v0.1",
    package_version: "0.1.1",
    git_commit: git.commit,
    git_tree: git.tree,
    git_dirty: false,
    dataset_sha256: computeDatasetHashes(),
    harness_sha256: computeHarnessHashes(),
    binaries: [
      {
        platform: process.platform === "win32" ? "win-x64" : "linux-x64",
        name: binaryName,
        source: `bin/${binaryName}`,
        sha256: sha256File(binaryPath),
        size_bytes: statSync(binaryPath).size,
      },
    ],
    environment: { harness_node: process.version.slice(1), os: "Linux", kernel: "test", arch: "x64" },
    overlays: overlayEntries(),
    dsh: { version: "0.4.0-rc.2", profile: "headless", host: null, models: null, open_decisions: [] },
    open_decisions: [],
  });
  writeJsonFile(join(snapshotDir, "master-manifest.json"), master);
  if (input.includeDshConfig) {
    writeDshConfigFixture(snapshotDir, input.snapshotId);
  }
  return {
    snapshotId: input.snapshotId,
    snapshotDir,
    binaryName,
    binarySha256: sha256File(binaryPath),
    binarySizeBytes: statSync(binaryPath).size,
    git,
  };
}

export function createSnapshotFixture(
  runsDir: string,
  snapshotId: string,
  options: SnapshotFixtureOptions = {},
): PhysicalSnapshot {
  return writeSnapshotFixture({
    runsDir,
    snapshotId,
    binaryScript: POSIX_VERSION_SCRIPT,
    includeDshConfig: options.includeDshConfig ?? true,
  });
}

export function createRunnableSnapshotFixture(
  runsDir: string,
  snapshotId: string,
  options: SnapshotFixtureOptions = {},
): PhysicalSnapshot {
  const bundlePath = join(REPO_ROOT, "dist", "norma.cjs");
  const binaryScript = `#!/bin/sh\nexec ${shellQuote(process.execPath)} ${shellQuote(bundlePath)} "$@"\n`;
  return writeSnapshotFixture({
    runsDir,
    snapshotId,
    binaryScript,
    includeDshConfig: options.includeDshConfig ?? true,
  });
}

function uniqueOverlays(block: DshBlock, split: "all" | "dev"): readonly OverlayEntry[] {
  const overlays: OverlayEntry[] = [];
  for (const task of buildTaskSources(block, { split })) {
    if (!overlays.some((entry) => entry.overlay_id === task.overlay.overlay_id)) {
      overlays.push(task.overlay);
    }
  }
  return overlays;
}

function preparedTasksFor(block: DshBlock, split: "all" | "dev"): Record<string, unknown>[] {
  const repetitions = repetitionsForBlock(block);
  const preparedTasks: Record<string, unknown>[] = [];
  for (const task of catalogTasksFor(block, split)) {
    for (let rep = 1; rep <= repetitions; rep += 1) {
      preparedTasks.push({ task_id: task.taskId, rep });
    }
  }
  return preparedTasks;
}

function manifestCommonFields(input: {
  readonly runId: string;
  readonly block: DshBlock;
  readonly split: "all" | "dev";
  readonly snapshot: SnapshotInfo;
  readonly rubricHash: string;
}): Record<string, unknown> {
  const dev = input.split === "dev";
  return {
    schema_version: 1,
    run_id: input.runId,
    eval_version: "v0.1",
    block: input.block,
    mode: "full",
    evidence_eligible: !dev,
    dev,
    dataset_split: input.split,
    simulated_user: input.block !== "agents",
    date_started: "2027-01-01T00:00:00.000Z",
    date_finished: "2027-01-01T00:01:00.000Z",
    operator: "test-operator",
    snapshot_id: input.snapshot.snapshotId,
    git_commit: input.snapshot.git.commit,
    git_tree: input.snapshot.git.tree,
    git_dirty: false,
    binary_source: "snapshot",
    binary_name: input.snapshot.binaryName,
    binary_sha256: input.snapshot.binarySha256,
    binary_size_bytes: input.snapshot.binarySizeBytes,
    binary_version: "norma 0.1.1",
    os: "Linux",
    arch: "x64",
    node_version: process.version,
    harness_node_version: process.version.slice(1),
    dataset_sha256: computeDatasetHashes(),
    rubric_sha256: {
      [BLOCK_RUBRICS[input.block]]: sha256File(join(REPO_ROOT, BLOCK_RUBRICS[input.block])),
    },
    harness_sha256: computeHarnessHashes(),
  };
}

function manifestDshFields(input: {
  readonly block: DshBlock;
  readonly split: "all" | "dev";
  readonly repetitions: number;
  readonly taskCount: number;
  readonly overlays: readonly OverlayEntry[];
  readonly primary: OverlayEntry;
  readonly preparedTasks: readonly Record<string, unknown>[];
  readonly rubricHash: string;
}): Record<string, unknown> {
  const firstTaskId = catalogTasksFor(input.block, input.split)[0]?.taskId ?? "task";
  return {
    overlays: input.overlays,
    overlay_id: input.primary.overlay_id,
    patch_sha256: input.primary.sha256,
    seed: null,
    repetitions: input.repetitions,
    result_files: ["manifest.json", "results.json", "report.md", "fixture-resolved.json", "rubric_scores.json"],
    report_path: "report.md",
    limitations:
      input.split === "dev" ? ["Dev split pilot preparation; evidence_eligible is false until official finalize."] : [],
    status: "completed",
    error: null,
    models: [TEST_MODEL],
    model: TEST_MODEL,
    dsh_version: "0.4.0-rc.2",
    dsh_profile: "headless",
    session_ids: ["session-1"],
    locale: input.primary.locale ?? "es",
    prompts_sha256: { [`${firstTaskId}/rep-1`]: "e".repeat(64) },
    instructions_sha256: { harness: "f".repeat(64) },
    exposed_tools: ["mcp__norma__norma_check"],
    sanitization: { applied: true, rules: [], replacements_count: 0 },
    external_changes: [],
    rubric_scores_file: "rubric_scores.json",
    rubric_scores_sha256: input.rubricHash,
    fixture_resolved: "fixture-resolved.json",
    prepared_tasks: input.preparedTasks,
    gate: { pass: true, failures: [] },
    counts: { tasks: input.taskCount },
  };
}

export function buildDshManifest(input: {
  readonly runId: string;
  readonly block: DshBlock;
  readonly split: "all" | "dev";
  readonly snapshot: SnapshotInfo;
  readonly rubricHash: string;
}): Record<string, unknown> {
  const overlays = uniqueOverlays(input.block, input.split);
  const primary = overlays[0];
  assert.ok(primary !== undefined);
  return {
    ...manifestCommonFields(input),
    ...manifestDshFields({
      block: input.block,
      split: input.split,
      repetitions: repetitionsForBlock(input.block),
      taskCount: catalogTasksFor(input.block, input.split).length,
      overlays,
      primary,
      preparedTasks: preparedTasksFor(input.block, input.split),
      rubricHash: input.rubricHash,
    }),
  };
}

export function expectBenchmarkError(action: () => unknown, code: string, exitCode: number): BenchmarkError {
  try {
    action();
    assert.fail(`expected ${code}`);
  } catch (error) {
    assert.equal(isBenchmarkError(error), true, error instanceof Error ? error.message : String(error));
    if (!isBenchmarkError(error)) {
      throw error;
    }
    assert.equal(error.code, code);
    assert.equal(error.exitCode, exitCode);
    return error;
  }
}
