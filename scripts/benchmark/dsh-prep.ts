import { existsSync } from "node:fs";
import { join } from "node:path";

import { forEachSequential } from "./async-utils.ts";
import { createSnapshotBinary, BinaryVerifier } from "./binary.ts";
import { loadCorpusRules, loadFixtureDefinitions, loadLatencyRules } from "./data.ts";
import { resolvePreparedOverlayChain } from "./dsh-config.ts";
import { copyProjectInto, parseModelsFile, renderValue } from "./dsh-prep-support.ts";
import { buildTaskSources } from "./dsh-prep-tasks.ts";
import type { PreparedCollection, PrepareDshOptions, PrepareDshResult, TaskScript } from "./dsh-prep-types.ts";
import { buildSkeletonManifest, resolvePrepareRunsDir, writePreparedRun } from "./dsh-prep-write.ts";
import { environmentError } from "./errors.ts";
import { ensureDir, hashTree, randomSuffix, removePath, sha256Text } from "./files.ts";
import type { FixtureCatalogs } from "./fixture-actions.ts";
import { cloneResolvedFixture, materializeFixture } from "./fixtures.ts";
import { assertCleanSnapshotCheckout, locateSnapshot, verifySnapshot } from "./snapshots.ts";
import type { OverlayEntry, ResolvedFixture } from "./types.ts";
import { assertWorkspaceGuard, defaultTmpEvalRoot } from "./workspace-guard.ts";

interface TemplateInput {
  readonly fixtureId: string;
  readonly definitions: ReturnType<typeof loadFixtureDefinitions>;
  readonly catalogs: FixtureCatalogs;
  readonly binary: ReturnType<typeof createSnapshotBinary>;
  readonly verifier: BinaryVerifier;
  readonly runId: string;
  readonly templates: Map<string, ResolvedFixture>;
}

async function templateForFixture(input: TemplateInput): Promise<ResolvedFixture> {
  const existing = input.templates.get(input.fixtureId);
  if (existing !== undefined) {
    return existing;
  }
  const definition = input.definitions.find((fixture) => fixture.id === input.fixtureId);
  if (definition === undefined) {
    throw environmentError("prepare_fixture_missing", `Fixture ${input.fixtureId} not found`);
  }
  const template = await materializeFixture({
    fixture: definition,
    catalogs: input.catalogs,
    binary: input.binary,
    verifier: input.verifier,
    runId: input.runId,
    purpose: "prepare-template",
  });
  input.templates.set(input.fixtureId, template);
  return template;
}

interface TaskPreparation {
  readonly fixtureEntry: Record<string, unknown>;
  readonly preparedTask: Record<string, unknown>;
}

function buildFixtureEntry(input: {
  readonly task: TaskScript;
  readonly template: ResolvedFixture;
  readonly workspaceSha: string;
  readonly rendered: unknown;
}): Record<string, unknown> {
  return {
    task_id: input.task.task_id,
    rep: input.task.rep,
    fixture_id: input.template.fixture_id,
    locale: input.task.locale,
    overlay_id: input.task.overlay.overlay_id,
    cwd_relative: input.task.cwd,
    expected_root_relative: ".",
    refs: input.template.refs,
    proposal_ids: input.template.proposal_ids,
    state: input.template.state,
    initial_state_sha256: input.template.initial_state_sha256,
    workspace_sha256: input.workspaceSha,
    rendered_script: input.rendered,
    workspace_cleaned: true,
  };
}

function prepareOneTask(input: {
  readonly options: PrepareDshOptions;
  readonly task: TaskScript;
  readonly template: ResolvedFixture;
  readonly initialized: boolean;
}): TaskPreparation {
  const root = join(defaultTmpEvalRoot(), input.options.runId.replaceAll(/[^A-Za-z0-9._-]+/gu, "-"));
  ensureDir(root);
  const workspace = join(root, `prep-${input.task.task_id}-${String(input.task.rep)}-${randomSuffix()}`);
  cloneResolvedFixture(input.template, workspace);
  try {
    if (input.task.project !== undefined) {
      copyProjectInto(input.task.project, workspace);
    }
    assertWorkspaceGuard({
      workspaceRoot: workspace,
      cwd: join(workspace, input.task.cwd),
      ...(input.initialized ? { expectedRoot: workspace } : {}),
      hasNorma: input.initialized,
    });
    const rendered = renderValue(input.task.script, input.template.refs);
    const fixtureEntry = buildFixtureEntry({
      task: input.task,
      template: input.template,
      workspaceSha: hashTree(workspace).sha256,
      rendered,
    });
    const preparedTask: Record<string, unknown> = {
      task_id: input.task.task_id,
      rep: input.task.rep,
      locale: input.task.locale,
      fixture: input.task.fixture,
      cwd: input.task.cwd,
      overlay: input.task.overlay,
      script: rendered,
      metadata: input.task.metadata,
      ...(input.task.project === undefined ? {} : { project: input.task.project }),
    };
    return { fixtureEntry, preparedTask };
  } finally {
    removePath(workspace);
  }
}

async function prepareAllTasks(input: {
  readonly options: PrepareDshOptions;
  readonly taskList: readonly TaskScript[];
  readonly definitions: ReturnType<typeof loadFixtureDefinitions>;
  readonly catalogs: FixtureCatalogs;
  readonly binary: ReturnType<typeof createSnapshotBinary>;
  readonly verifier: BinaryVerifier;
}): Promise<PreparedCollection> {
  const templates = new Map<string, ResolvedFixture>();
  const fixtureEntries: Record<string, unknown>[] = [];
  const promptsSha: Record<string, string> = {};
  const preparedTasks: Record<string, unknown>[] = [];
  try {
    await forEachSequential(input.taskList, async (task) => {
      const template = await templateForFixture({
        fixtureId: task.fixture,
        definitions: input.definitions,
        catalogs: input.catalogs,
        binary: input.binary,
        verifier: input.verifier,
        runId: input.options.runId,
        templates,
      });
      const definition = input.definitions.find((fixture) => fixture.id === task.fixture);
      const prepared = prepareOneTask({
        options: input.options,
        task,
        template,
        initialized: definition?.initialized ?? true,
      });
      fixtureEntries.push(prepared.fixtureEntry);
      promptsSha[`${task.task_id}/rep-${String(task.rep)}`] = sha256Text(
        JSON.stringify(prepared.fixtureEntry["rendered_script"]),
      );
      preparedTasks.push(prepared.preparedTask);
    });
  } finally {
    for (const template of templates.values()) {
      removePath(template.workspace_root);
    }
  }
  return { fixtureEntries, promptsSha, preparedTasks };
}

function collectUsedOverlays(tasks: readonly TaskScript[]): readonly OverlayEntry[] {
  const overlays: OverlayEntry[] = [];
  for (const task of tasks) {
    if (!overlays.some((entry) => entry.overlay_id === task.overlay.overlay_id)) {
      overlays.push(task.overlay);
    }
  }
  return overlays;
}

export async function prepareDsh(options: PrepareDshOptions): Promise<PrepareDshResult> {
  const runsDir = resolvePrepareRunsDir(options);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/u.test(options.runId)) {
    throw environmentError("prepare_invalid_run_id", "run-id does not match required pattern");
  }
  const runDir = join(runsDir, options.runId);
  if (existsSync(runDir)) {
    throw environmentError("run_id_exists", `Run directory already exists and is immutable: ${options.runId}`);
  }
  const model = parseModelsFile(options.modelsFile);
  const snapshotDir = locateSnapshot({
    runsDir,
    snapshotId: options.snapshotId,
    ...(options.officialRunsDir === undefined ? {} : { officialRunsDir: options.officialRunsDir }),
  });
  const master = verifySnapshot(snapshotDir);
  assertCleanSnapshotCheckout(master);
  const binary = createSnapshotBinary(snapshotDir);
  const verifier = new BinaryVerifier();
  const catalogs: FixtureCatalogs = {
    corpusById: new Map(loadCorpusRules().map((rule) => [rule.id, rule])),
    latencyById: new Map(loadLatencyRules().map((rule) => [rule.id, rule])),
  };
  const definitions = loadFixtureDefinitions();
  const taskList = buildTaskSources(options.block, { split: options.split });
  const overlays = resolvePreparedOverlayChain({
    snapshotDir,
    snapshotId: master.snapshot_id,
    model,
    usedOverlays: collectUsedOverlays(taskList),
  });
  const collection = await prepareAllTasks({ options, taskList, definitions, catalogs, binary, verifier });
  const manifest = buildSkeletonManifest({ options, binary, model, collection, master, overlays });
  const writtenRunDir = writePreparedRun({ runsDir, runId: options.runId, options, manifest, collection });
  return {
    runDir: writtenRunDir,
    skeletonPath: join(writtenRunDir, "manifest.skeleton.json"),
    fixtureResolvedPath: join(writtenRunDir, "fixture-resolved.json"),
    tasks: taskList,
    manifest,
  };
}
