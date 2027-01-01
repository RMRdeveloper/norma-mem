import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { loadAgentTasks, loadFluencyData, loadMcpTasks, loadProposalTasks, REPO_ROOT } from "./data.ts";
import { BLOCK_RUBRICS } from "./dsh-prep-support.ts";
import { environmentError } from "./errors.ts";
import { movePath, sha256File, writeJsonFile } from "./files.ts";
import { runManifestSchema, type RunManifest } from "./manifest-schema.ts";
import type { RubricTaskContext } from "./rubric-validation.ts";
import { computeDatasetHashes, computeHarnessHashes } from "./snapshots.ts";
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

export interface BlockTaskContext {
  readonly context: RubricTaskContext;
  readonly turns: number;
}

export function blockTaskMap(block: DshBlock): ReadonlyMap<string, BlockTaskContext> {
  const map = new Map<string, BlockTaskContext>();
  if (block === "agents") {
    for (const task of loadAgentTasks()) {
      map.set(task.id, { context: { id: task.id, criteria: task.criteria }, turns: 1 });
    }
  } else if (block === "mcp-tools") {
    for (const task of loadMcpTasks()) {
      map.set(task.id, { context: { id: task.id }, turns: task.turns.length });
    }
  } else if (block === "proposal-language") {
    for (const task of loadProposalTasks()) {
      map.set(task.id, {
        context: { id: task.id, archetype: task.archetype },
        turns: task.clarification_if_asked === null ? 1 : 2,
      });
    }
  } else {
    for (const task of loadFluencyData().tasks) {
      map.set(task.id, { context: { id: task.id, criteria: task.criteria }, turns: task.turns.length });
    }
  }
  return map;
}

function taskIdsForManifest(
  manifest: RunManifest,
  block: DshBlock,
): { readonly ids: readonly string[]; readonly errors: readonly string[] } {
  const taskMap = blockTaskMap(block);
  const prepared = manifest.prepared_tasks;
  if (prepared === undefined || prepared.length === 0) {
    return { ids: [...taskMap.keys()].toSorted(), errors: [] };
  }
  const ids = new Set<string>();
  const errors: string[] = [];
  for (const entry of prepared) {
    const taskId = typeof entry["task_id"] === "string" ? entry["task_id"] : null;
    if (taskId === null) {
      errors.push("prepared_tasks entry lacks task_id");
      continue;
    }
    if (!taskMap.has(taskId)) {
      errors.push(`prepared_tasks references unknown task ${taskId}`);
    }
    ids.add(taskId);
  }
  return { ids: [...ids].toSorted(), errors };
}

export interface LoadedFinalizeContext {
  readonly runsDir: string;
  readonly runDir: string;
  readonly manifest: RunManifest;
  readonly taskIds: readonly string[];
  readonly taskContexts: readonly RubricTaskContext[];
  readonly transcriptTasks: readonly TranscriptTaskSpec[];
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
  const selection = taskIdsForManifest(manifest, options.block);
  if (selection.errors.length > 0) {
    throw environmentError("finalize_tasks_invalid", "prepared_tasks is invalid", { errors: selection.errors });
  }
  const taskMap = blockTaskMap(options.block);
  const taskContexts = selection.ids
    .map((id) => taskMap.get(id)?.context)
    .filter((item): item is RubricTaskContext => item !== undefined);
  const transcriptTasks = selection.ids.map((id) => ({ taskId: id, turns: taskMap.get(id)?.turns ?? 1 }));
  return { runsDir, runDir, manifest, taskIds: selection.ids, taskContexts, transcriptTasks };
}

function mapsEqual(left: Readonly<Record<string, string>>, right: Readonly<Record<string, string>>): boolean {
  const leftKeys = Object.keys(left).toSorted();
  const rightKeys = Object.keys(right).toSorted();
  return JSON.stringify(leftKeys) === JSON.stringify(rightKeys) && leftKeys.every((key) => left[key] === right[key]);
}

export function verifyManifestHashes(
  manifest: RunManifest,
  block: DshBlock,
  rubricScoresPath: string,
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
  for (const [relativePath, expectedHash] of Object.entries(manifest.rubric_sha256)) {
    const absolute = join(REPO_ROOT, relativePath);
    if (!existsSync(absolute)) {
      errors.push(`rubric file missing: ${relativePath}`);
    } else if (sha256File(absolute) !== expectedHash) {
      errors.push(`rubric hash mismatch: ${relativePath}`);
    }
  }
  for (const overlay of manifest.overlays) {
    const absolute = join(REPO_ROOT, overlay.path);
    if (!existsSync(absolute)) {
      errors.push(`overlay missing: ${overlay.path}`);
    } else if (sha256File(absolute) !== overlay.sha256) {
      errors.push(`overlay hash mismatch: ${overlay.path}`);
    }
  }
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
