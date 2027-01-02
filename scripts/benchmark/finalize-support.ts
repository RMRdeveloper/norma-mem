import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { BLOCK_RUBRICS } from "./block-rubrics.ts";
import { REPO_ROOT } from "./data.ts";
import { environmentError } from "./errors.ts";
import { movePath, sha256File, writeJsonFile } from "./files.ts";
import { verifyManifestTraceability } from "./finalize-traceability.ts";
import { runManifestSchema, type MasterManifest, type RunManifest } from "./manifest-schema.ts";
import type { RubricTaskContext } from "./rubric-validation.ts";
import { computeDatasetHashes, computeHarnessHashes, snapshotDirFor, verifySnapshot } from "./snapshots.ts";
import { catalogTasksFor, repetitionsForBlock } from "./task-matrix.ts";
import type { TranscriptTaskSpec } from "./transcripts.ts";
import type { DshBlock } from "./types.ts";
import { isRecord } from "./validation-types.ts";

export interface FinalizeDshOptions {
  readonly block: DshBlock;
  readonly runId: string;
  readonly transcripts: string;
  readonly rubricScores: string;
  readonly results?: string;
  readonly runsDir?: string;
}

export interface FinalizeDshResult {
  readonly runDir: string;
  readonly manifest: RunManifest;
  readonly results: Readonly<Record<string, unknown>>;
  readonly reportPath: string;
  readonly rubricSummary: Readonly<Record<string, number>>;
}

export interface LoadedFinalizeContext {
  readonly runsDir: string;
  readonly runDir: string;
  readonly manifest: RunManifest;
  readonly taskIds: readonly string[];
  readonly taskContexts: readonly RubricTaskContext[];
  readonly transcriptTasks: readonly TranscriptTaskSpec[];
}

interface PreparedSelection {
  readonly ids: readonly string[];
  readonly errors: readonly string[];
}

function expectedPreparedKeys(catalog: ReturnType<typeof catalogTasksFor>, repetitions: number): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const task of catalog) {
    for (let rep = 1; rep <= repetitions; rep += 1) {
      keys.add(`${task.taskId}#${String(rep)}`);
    }
  }
  return keys;
}

function checkPreparedEntry(input: {
  readonly entry: Record<string, unknown>;
  readonly block: DshBlock;
  readonly split: "all" | "dev";
  readonly taskIds: ReadonlySet<string>;
  readonly expectedRepetitions: number;
  readonly seen: Set<string>;
  readonly errors: string[];
}): void {
  const { entry, block, split, taskIds, expectedRepetitions, seen, errors } = input;
  const taskId = typeof entry["task_id"] === "string" ? entry["task_id"] : null;
  if (taskId === null) {
    errors.push("prepared_tasks entry lacks task_id");
    return;
  }
  const rep = typeof entry["rep"] === "number" && Number.isInteger(entry["rep"]) ? entry["rep"] : null;
  if (rep === null || rep < 1) {
    errors.push(`prepared_tasks entry for ${taskId} lacks a valid positive integer rep`);
    return;
  }
  if (!taskIds.has(taskId)) {
    errors.push(`prepared_tasks references task ${taskId} outside ${block}/${split}`);
    return;
  }
  if (rep > expectedRepetitions) {
    errors.push(`prepared_tasks references rep ${String(rep)} outside 1..${String(expectedRepetitions)} for ${taskId}`);
    return;
  }
  const key = `${taskId}#${String(rep)}`;
  if (seen.has(key)) {
    errors.push(`duplicate prepared_tasks entry for ${taskId} rep ${String(rep)}`);
  }
  seen.add(key);
}

function validatePreparedTasks(manifest: RunManifest, block: DshBlock): PreparedSelection {
  if (block === "fluency" && manifest.dataset_split !== "all") {
    return { ids: [], errors: ["fluency requires dataset_split all"] };
  }
  const catalog = catalogTasksFor(block, manifest.dataset_split);
  const expectedRepetitions = repetitionsForBlock(block);
  if (catalog.length === 0) {
    return { ids: [], errors: [`catalog for ${block}/${manifest.dataset_split} is empty`] };
  }
  const errors: string[] = [];
  if (manifest.repetitions !== expectedRepetitions) {
    errors.push(`repetitions must be ${String(expectedRepetitions)} for ${block}`);
  }
  const prepared = manifest.prepared_tasks;
  if (prepared === undefined || prepared.length === 0) {
    errors.push("prepared_tasks is required and must not be empty");
    return { ids: catalog.map((task) => task.taskId), errors };
  }
  const taskIds = new Set(catalog.map((task) => task.taskId));
  const seen = new Set<string>();
  for (const entry of prepared) {
    checkPreparedEntry({
      entry,
      block,
      split: manifest.dataset_split,
      taskIds,
      expectedRepetitions,
      seen,
      errors,
    });
  }
  for (const key of [...expectedPreparedKeys(catalog, expectedRepetitions)].toSorted()) {
    if (!seen.has(key)) {
      const [taskId, rep] = key.split("#");
      errors.push(`missing prepared_tasks entry for ${taskId ?? ""} rep ${rep ?? ""}`);
    }
  }
  return { ids: catalog.map((task) => task.taskId), errors };
}

export function loadFinalizeContext(options: FinalizeDshOptions): LoadedFinalizeContext {
  const runsDir = resolve(options.runsDir ?? join(REPO_ROOT, "benchmarks", "runs"));
  const runDir = join(runsDir, options.runId);
  if (!existsSync(runDir)) {
    throw environmentError("finalize_run_missing", `Run directory not found: ${options.runId}`);
  }
  const manifestPath = join(runDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw environmentError("finalize_manifest_missing", "manifest.json is missing; complete it before finalize-dsh");
  }
  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(readFileSync(manifestPath, "utf8")) as unknown;
  } catch (error) {
    throw environmentError("finalize_manifest_invalid", "manifest.json is not valid JSON", null, error);
  }
  const parsedManifest = runManifestSchema.safeParse(rawManifest);
  if (!parsedManifest.success) {
    throw environmentError("finalize_manifest_invalid", "manifest.json failed schema validation", {
      issues: parsedManifest.error.issues.map((issue) => issue.message),
    });
  }
  const manifest = parsedManifest.data;
  if (manifest.block !== options.block || manifest.run_id !== options.runId) {
    throw environmentError("finalize_manifest_mismatch", "manifest block/run_id does not match CLI arguments");
  }
  if (manifest.status !== "completed") {
    throw environmentError("finalize_manifest_incomplete", "manifest status must be completed before finalize-dsh");
  }
  const selection = validatePreparedTasks(manifest, options.block);
  if (selection.errors.length > 0) {
    throw environmentError("finalize_tasks_invalid", "prepared_tasks is missing, incomplete or invalid", {
      errors: selection.errors,
    });
  }
  const catalog = catalogTasksFor(options.block, manifest.dataset_split);
  return {
    runsDir,
    runDir,
    manifest,
    taskIds: selection.ids,
    taskContexts: catalog.map((task) => task.context),
    transcriptTasks: catalog.map((task) => ({ taskId: task.taskId, turns: task.turns })),
  };
}

function mapsEqual(left: Readonly<Record<string, string>>, right: Readonly<Record<string, string>>): boolean {
  const leftKeys = Object.keys(left).toSorted();
  const rightKeys = Object.keys(right).toSorted();
  return JSON.stringify(leftKeys) === JSON.stringify(rightKeys) && leftKeys.every((key) => left[key] === right[key]);
}

function verifyFileHashes(input: {
  readonly entries: readonly (readonly [string, string])[];
  readonly label: string;
}): readonly string[] {
  const errors: string[] = [];
  for (const [relativePath, expectedHash] of input.entries) {
    const absolute = join(REPO_ROOT, relativePath);
    if (!existsSync(absolute)) {
      errors.push(`${input.label} missing: ${relativePath}`);
    } else if (sha256File(absolute) !== expectedHash) {
      errors.push(`${input.label} hash mismatch: ${relativePath}`);
    }
  }
  return errors;
}

export function verifyManifestHashes(
  manifest: RunManifest,
  block: DshBlock,
  rubricScoresPath: string,
  runsDir: string,
): readonly string[] {
  const errors: string[] = [];
  if (!mapsEqual(manifest.dataset_sha256, computeDatasetHashes())) {
    errors.push("dataset_sha256 does not match the complete current dataset map");
  }
  if (!mapsEqual(manifest.harness_sha256, computeHarnessHashes())) {
    errors.push("harness_sha256 does not match current harness files");
  }
  const requiredRubric = BLOCK_RUBRICS[block];
  if (manifest.rubric_sha256[requiredRubric] === undefined) {
    errors.push(`rubric_sha256 must include ${requiredRubric}`);
  }
  errors.push(
    ...verifyFileHashes({ entries: Object.entries(manifest.rubric_sha256), label: "rubric file" }),
    ...verifyFileHashes({
      entries: manifest.overlays.map((overlay) => [overlay.path, overlay.sha256] as const),
      label: "overlay",
    }),
  );
  if (manifest.snapshot_id === null) {
    errors.push("snapshot_id is required for finalized DSH evidence");
    return errors;
  }
  const snapshotDir = snapshotDirFor(runsDir, manifest.snapshot_id);
  let master: MasterManifest;
  try {
    master = verifySnapshot(snapshotDir);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "snapshot verification failed");
    return errors;
  }
  errors.push(...verifyManifestTraceability({ manifest, master, runsDir }));
  if (sha256File(rubricScoresPath) !== manifest.rubric_scores_sha256) {
    errors.push("rubric_scores_sha256 does not match rubric scores file");
  }
  return errors;
}

export function resolveRubricScoresPath(runDir: string, inputPath: string): string {
  const direct = resolve(inputPath);
  if (existsSync(direct)) {
    return direct;
  }
  const inRun = join(runDir, inputPath);
  return existsSync(inRun) ? inRun : direct;
}

export function resolveResultsInput(path: string | undefined, runDir: string): Readonly<Record<string, unknown>> {
  if (path === undefined) {
    return {};
  }
  const direct = resolve(path);
  const candidate = existsSync(direct) ? direct : join(runDir, path);
  if (!existsSync(candidate)) {
    throw environmentError("finalize_results_missing", `Results file not found: ${path}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(candidate, "utf8")) as unknown;
  } catch (error) {
    throw environmentError("finalize_results_invalid", "Results file is not valid JSON", null, error);
  }
  if (!isRecord(parsed)) {
    throw environmentError("finalize_results_invalid", "Results file must contain a JSON object");
  }
  return parsed;
}

export function writeAtomicJson(path: string, value: unknown): void {
  const temporary = `${path}.tmp`;
  writeJsonFile(temporary, value);
  movePath(temporary, path);
}
