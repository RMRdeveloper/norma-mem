import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

import { createSnapshotBinary } from "./binary.ts";
import { BLOCK_RUBRICS } from "./block-rubrics.ts";
import { REPO_ROOT } from "./data.ts";
import { parseModelsFile } from "./dsh-prep-support.ts";
import type { PrepareDshOptions, PreparedCollection } from "./dsh-prep-types.ts";
import { environmentError } from "./errors.ts";
import { movePath, randomSuffix, removePath, sha256File, sha256Text, writeJsonFile, writeTextFile } from "./files.ts";
import { computeDatasetHashes, computeHarnessHashes, readMasterManifest, snapshotDirFor } from "./snapshots.ts";
import { repetitionsForBlock } from "./task-matrix.ts";
import { assertRunsDirOutsideRepo } from "./workspace-guard.ts";

export function resolvePrepareRunsDir(options: PrepareDshOptions): string {
  if (options.split === "dev") {
    if (options.runsDir === undefined) {
      throw environmentError(
        "pilot_runs_dir_missing",
        "--split dev requires an explicit --runs-dir outside the repository",
      );
    }
    return assertRunsDirOutsideRepo(options.runsDir);
  }
  return resolve(options.runsDir ?? join(REPO_ROOT, "benchmarks", "runs"));
}

export function locateSnapshot(runsDir: string, snapshotId: string): string {
  const candidate = snapshotDirFor(runsDir, snapshotId);
  if (existsSync(candidate)) {
    return candidate;
  }
  const official = snapshotDirFor(join(REPO_ROOT, "benchmarks", "runs"), snapshotId);
  if (existsSync(official)) {
    return official;
  }
  throw environmentError("snapshot_missing", `Snapshot ${snapshotId} was not found in runs-dir`);
}

function skeletonRuntime(input: {
  readonly options: PrepareDshOptions;
  readonly binary: ReturnType<typeof createSnapshotBinary>;
  readonly collection: PreparedCollection;
  readonly master: ReturnType<typeof readMasterManifest>;
}): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    schema_version: 1,
    run_id: input.options.runId,
    eval_version: "v0.1",
    block: input.options.block,
    mode: "full",
    status: "prepared",
    evidence_eligible: false,
    dev: input.options.split === "dev",
    dataset_split: input.options.split === "dev" ? "dev" : "all",
    simulated_user: input.options.block !== "agents",
    date_started: now,
    date_finished: now,
    operator: input.options.operator ?? "norma-benchmark-harness",
    snapshot_id: input.options.snapshotId,
    git_commit: input.master.git_commit,
    git_tree: input.master.git_tree,
    git_dirty: input.master.git_dirty,
    binary_source: "snapshot",
    binary_name: input.binary.name,
    binary_sha256: input.binary.sha256,
    binary_size_bytes: input.binary.sizeBytes,
    binary_version: input.binary.version,
    os: process.platform,
    arch: process.arch,
    node_version: process.version,
    harness_node_version: process.version.slice(1),
    dataset_sha256: computeDatasetHashes(),
    rubric_sha256: {
      [BLOCK_RUBRICS[input.options.block]]: sha256File(join(REPO_ROOT, BLOCK_RUBRICS[input.options.block])),
    },
    harness_sha256: computeHarnessHashes(),
  };
}

function skeletonRunDetails(input: {
  readonly options: PrepareDshOptions;
  readonly collection: PreparedCollection;
  readonly master: ReturnType<typeof readMasterManifest>;
}): Record<string, unknown> {
  const primary = input.collection.usedOverlays[0];
  return {
    overlays: input.collection.usedOverlays,
    ...(primary === undefined
      ? {}
      : { overlay_id: primary.overlay_id, patch_sha256: primary.sha256, locale: primary.locale }),
    seed: null,
    repetitions: repetitionsForBlock(input.options.block),
    result_files: ["manifest.json", "results.json", "report.md", "fixture-resolved.json", "rubric_scores.json"],
    report_path: "report.md",
    limitations:
      input.options.split === "dev"
        ? ["Dev split pilot preparation; evidence_eligible is false until official finalize."]
        : [],
    error: null,
    dsh_version: input.master.dsh.version,
    dsh_profile: "headless",
    session_ids: [],
    prompts_sha256: input.collection.promptsSha,
    instructions_sha256: { harness: sha256Text("Norma F12 DSH instructions v0.1") },
    exposed_tools: [],
    sanitization: { applied: true, rules: [], replacements_count: 0 },
    rubric_scores_file: "rubric_scores.json",
    fixture_resolved: "fixture-resolved.json",
    prepared_tasks: input.collection.preparedTasks,
  };
}

export function buildSkeletonManifest(input: {
  readonly options: PrepareDshOptions;
  readonly binary: ReturnType<typeof createSnapshotBinary>;
  readonly model: ReturnType<typeof parseModelsFile>;
  readonly collection: PreparedCollection;
  readonly master: ReturnType<typeof readMasterManifest>;
}): Record<string, unknown> {
  return { ...skeletonRuntime(input), ...skeletonRunDetails(input), models: [input.model], model: input.model };
}

export function writePreparedRun(input: {
  readonly runsDir: string;
  readonly runId: string;
  readonly options: PrepareDshOptions;
  readonly manifest: Record<string, unknown>;
  readonly collection: PreparedCollection;
}): string {
  const runDir = join(input.runsDir, input.runId);
  const staging = join(input.runsDir, `.staging-prepare-${input.runId}-${randomSuffix()}`);
  try {
    mkdirSync(staging, { recursive: true });
    writeJsonFile(join(staging, "manifest.skeleton.json"), input.manifest);
    writeJsonFile(join(staging, "fixture-resolved.json"), {
      schema_version: 1,
      run_id: input.runId,
      entries: input.collection.fixtureEntries,
    });
    writeJsonFile(join(staging, "task-scripts.json"), {
      schema_version: 1,
      run_id: input.runId,
      tasks: input.collection.preparedTasks,
    });
    writeTextFile(
      join(staging, "PREPARE.md"),
      `# Preparación DSH ${input.runId}\n\nBloque: ${input.options.block}. Split: ${input.options.split}. Tareas: ${String(input.collection.preparedTasks.length)}. Preparado sin lanzar DSH; los workspaces temporales se materializaron, pasaron el preflight y se limpiaron. Complete manifest.json y las trazas/rúbricas antes de finalize-dsh.\n`,
    );
    movePath(staging, runDir);
    return runDir;
  } catch (error) {
    removePath(staging);
    throw error;
  }
}
