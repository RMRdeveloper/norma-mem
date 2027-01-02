import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { prepareDsh } from "../scripts/benchmark/dsh-prep.ts";
import { ensureDir, randomSuffix, removePath, writeJsonFile } from "../scripts/benchmark/files.ts";
import { finalizeDsh } from "../scripts/benchmark/finalize.ts";
import { runManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import type { OverlayEntry } from "../scripts/benchmark/types.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";
import { expectedRubricEntries, writeRubricScores, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import {
  buildDshManifest,
  createRunnableSnapshotFixture,
  createSnapshotFixture,
  expectBenchmarkError,
  HASH_A,
  OTHER_MODEL_ID,
  TEST_MODEL,
  type PhysicalSnapshot,
} from "./benchmark-finalize-fixtures.test.ts";

function setupAgentsRun(root: string): {
  readonly runsDir: string;
  readonly runId: string;
  readonly runDir: string;
  readonly externalRoot: string;
  readonly snapshot: PhysicalSnapshot;
  readonly rubric: { readonly path: string; readonly hash: string };
  readonly manifest: Record<string, unknown>;
} {
  const runsDir = join(root, "runs");
  const runId = "finalize-agents-run";
  const runDir = join(runsDir, runId);
  ensureDir(runDir);
  const snapshot = createSnapshotFixture(runsDir, "snap-agents-test", { includeDshConfig: false });
  const externalRoot = join(root, "external-evidence");
  writeTranscripts(join(externalRoot, "transcripts"), "agents", "all");
  const rubric = writeRubricScores({ runDir, runId, block: "agents", split: "all" });
  const manifest = buildDshManifest({
    runId,
    block: "agents",
    split: "all",
    snapshot,
    rubricHash: rubric.hash,
  });
  writeJsonFile(join(runDir, "manifest.json"), manifest);
  return { runsDir, runId, runDir, externalRoot, snapshot, rubric, manifest };
}

function assertFinalizedAgentsRun(
  finalized: ReturnType<typeof finalizeDsh>,
  input: ReturnType<typeof setupAgentsRun>,
): void {
  assert.equal(finalized.manifest.status, "completed");
  assert.equal(finalized.manifest.survey_sha256, undefined);
  assert.equal(finalized.rubricSummary.entries, expectedRubricEntries("agents", "all"));
  assert.equal((finalized.manifest.sanitization?.replacements_count ?? 0) > 0, true);
  assert.ok(finalized.manifest.sanitization?.rules.includes("email"));
  assert.ok(finalized.manifest.sanitization?.rules.includes("env_value:ACME_SECRET"));
  assert.equal(finalized.results["rubric_scores_file"], "rubric_scores.json");
  assert.ok(finalized.results["sanitization"] !== undefined);
  const archived = readFileSync(join(input.runDir, "transcripts", "AGT-ES-01", "rep-1", "turn-1.final.txt"), "utf8");
  assert.equal(archived.includes("valor-secreto"), false);
  assert.ok(archived.includes("<env:ACME_SECRET>"));
  assert.equal(archived.includes("ana@example.invalid"), false);
  assert.ok(archived.includes("<email>"));
  assert.equal(existsSync(join(input.runDir, "results.json")), true);
  assert.ok(readFileSync(join(input.runDir, "report.md"), "utf8").includes("PASS"));
  const finalManifest = JSON.parse(readFileSync(join(input.runDir, "manifest.json"), "utf8")) as unknown;
  const parsedFinal = runManifestSchema.safeParse(finalManifest);
  assert.equal(parsedFinal.success, true, JSON.stringify(parsedFinal.error?.issues));
  if (parsedFinal.success) {
    assert.equal(parsedFinal.data.git_commit, input.snapshot.git.commit);
    assert.equal(parsedFinal.data.git_tree, input.snapshot.git.tree);
    assert.equal(parsedFinal.data.snapshot_id, input.snapshot.snapshotId);
    assert.equal(parsedFinal.data.binary_sha256, input.snapshot.binarySha256);
  }
}

test(
  "finalize-dsh validates full matrix, snapshot traceability and external transcripts",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-runs-${randomSuffix()}`);
    try {
      const fixture = setupAgentsRun(root);
      const finalized = finalizeDsh({
        block: "agents",
        runId: fixture.runId,
        transcripts: fixture.externalRoot,
        rubricScores: fixture.rubric.path,
        runsDir: fixture.runsDir,
      });
      assertFinalizedAgentsRun(finalized, fixture);
    } finally {
      removePath(root);
    }
  },
);

test(
  "finalize-dsh rejects invented snapshot, commit, binary hash or size",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-trace-${randomSuffix()}`);
    try {
      const fixture = setupAgentsRun(root);
      const mutations: readonly { readonly label: string; readonly patch: Record<string, unknown> }[] = [
        { label: "snapshot_id", patch: { snapshot_id: "snap-missing" } },
        { label: "git_commit", patch: { git_commit: "0".repeat(40) } },
        { label: "git_tree", patch: { git_tree: "0".repeat(40) } },
        { label: "binary_sha256", patch: { binary_sha256: HASH_A } },
        { label: "binary_size_bytes", patch: { binary_size_bytes: fixture.snapshot.binarySizeBytes + 1 } },
      ];
      for (const mutation of mutations) {
        writeJsonFile(join(fixture.runDir, "manifest.json"), { ...fixture.manifest, ...mutation.patch });
        const error = expectBenchmarkError(
          () =>
            finalizeDsh({
              block: "agents",
              runId: fixture.runId,
              transcripts: fixture.externalRoot,
              rubricScores: fixture.rubric.path,
              runsDir: fixture.runsDir,
            }),
          "finalize_hash_mismatch",
          3,
        );
        assert.match(JSON.stringify(error.details), /snapshot|binary|git/iu, mutation.label);
        assert.equal(existsSync(join(fixture.runDir, "results.json")), false);
      }
    } finally {
      removePath(root);
    }
  },
);

interface DevPilotFixture {
  readonly snapshot: PhysicalSnapshot;
  readonly prepared: Awaited<ReturnType<typeof prepareDsh>>;
  readonly externalRoot: string;
  readonly rubric: { readonly path: string; readonly hash: string };
}

async function prepareDevPilot(input: {
  readonly root: string;
  readonly runsDir: string;
  readonly officialRunsDir: string;
  readonly runId: string;
}): Promise<DevPilotFixture> {
  const snapshot = createRunnableSnapshotFixture(input.officialRunsDir, "snap-dev-fallback");
  ensureDir(input.runsDir);
  const modelsPath = join(input.root, "models.json");
  writeJsonFile(modelsPath, TEST_MODEL);
  const prepared = await prepareDsh({
    block: "agents",
    snapshotId: snapshot.snapshotId,
    runId: input.runId,
    modelsFile: modelsPath,
    split: "dev",
    runsDir: input.runsDir,
    officialRunsDir: input.officialRunsDir,
  });
  const externalRoot = join(input.root, "external-evidence");
  writeTranscripts(join(externalRoot, "transcripts"), "agents", "dev");
  const rubric = writeRubricScores({ runDir: prepared.runDir, runId: input.runId, block: "agents", split: "dev" });
  writeJsonFile(join(prepared.runDir, "manifest.json"), {
    ...prepared.manifest,
    status: "completed",
    rubric_scores_sha256: rubric.hash,
    gate: { pass: true, failures: [] },
    counts: { tasks: prepared.tasks.length },
  });
  return { snapshot, prepared, externalRoot, rubric };
}

function assertPreparedDevPilot(input: {
  readonly prepared: DevPilotFixture["prepared"];
  readonly snapshot: PhysicalSnapshot;
  readonly runsDir: string;
}): void {
  assert.equal(input.prepared.tasks.length, 6);
  assert.equal(
    input.prepared.tasks.every((task) => task.task_id.startsWith("AGT-")),
    true,
  );
  assert.equal(existsSync(join(input.runsDir, "_snapshots", input.snapshot.snapshotId)), false);
  assert.equal(input.prepared.manifest["dev"], true);
  assert.equal(input.prepared.manifest["dataset_split"], "dev");
  assert.equal(input.prepared.manifest["evidence_eligible"], false);
  assert.equal(input.prepared.manifest["binary_source"], "snapshot");
  assert.equal(input.prepared.manifest["snapshot_id"], input.snapshot.snapshotId);
  const overlays = input.prepared.manifest["overlays"] as readonly OverlayEntry[];
  const mcpOverlays = overlays.filter((overlay) => overlay.role === "mcp");
  assert.equal(mcpOverlays.length > 0, true);
  assert.deepEqual(
    overlays.map((overlay) => overlay.role),
    [...mcpOverlays.map(() => "mcp"), "config", "model"],
  );
  assert.equal(overlays.at(-2)?.overlay_id, "config-opencode-go");
  assert.equal(overlays.at(-1)?.overlay_id, `model-${TEST_MODEL.id}`);
  assert.equal(
    overlays.some((overlay) => overlay.overlay_id === `model-${OTHER_MODEL_ID}`),
    false,
  );
  assert.equal(input.prepared.manifest["overlay_id"], mcpOverlays[0]?.overlay_id);
  assert.equal(input.prepared.manifest["patch_sha256"], mcpOverlays[0]?.sha256);
}

function assertFinalizedDevPilot(input: {
  readonly finalized: ReturnType<typeof finalizeDsh>;
  readonly fixture: DevPilotFixture;
  readonly runsDir: string;
}): void {
  const { finalized, fixture, runsDir } = input;
  assert.equal(finalized.manifest.status, "completed");
  assert.equal(finalized.manifest.dev, true);
  assert.equal(finalized.manifest.evidence_eligible, false);
  assert.equal(finalized.manifest.dataset_split, "dev");
  assert.equal(finalized.manifest.snapshot_id, fixture.snapshot.snapshotId);
  assert.equal(finalized.manifest.binary_sha256, fixture.snapshot.binarySha256);
  assert.equal(finalized.manifest.repetitions, 1);
  assert.equal(finalized.results["rubric_scores_sha256"], fixture.rubric.hash);
  assert.equal(existsSync(join(finalized.runDir, "results.json")), true);
  assert.equal(existsSync(join(runsDir, "_snapshots", fixture.snapshot.snapshotId)), false);
  assert.deepEqual(finalized.manifest.overlays, fixture.prepared.manifest["overlays"]);
  assert.equal(finalized.manifest.overlay_id, fixture.prepared.manifest["overlay_id"]);
  assert.equal(finalized.manifest.patch_sha256, fixture.prepared.manifest["patch_sha256"]);
}

test(
  "prepare-dsh dev and finalize-dsh share official snapshot fallback",
  { skip: process.platform === "win32" },
  async () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-dev-${randomSuffix()}`);
    const runsDir = join(root, "pilot-runs");
    const officialRunsDir = join(root, "official-runs");
    const runId = `finalize-dev-${randomSuffix()}`;
    try {
      const fixture = await prepareDevPilot({ root, runsDir, officialRunsDir, runId });
      assertPreparedDevPilot({ prepared: fixture.prepared, snapshot: fixture.snapshot, runsDir });
      const finalized = finalizeDsh({
        block: "agents",
        runId,
        transcripts: fixture.externalRoot,
        rubricScores: fixture.rubric.path,
        runsDir,
        officialRunsDir,
      });
      assertFinalizedDevPilot({ finalized, fixture, runsDir });
    } finally {
      removePath(root);
      removePath(join(defaultTmpEvalRoot(), runId));
    }
  },
);
