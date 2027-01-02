import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";

import type { BinarySpec } from "../scripts/benchmark/binary.ts";
import { REPO_ROOT } from "../scripts/benchmark/data.ts";
import { overlayEntries } from "../scripts/benchmark/dsh-overlays.ts";
import { buildSkeletonManifest } from "../scripts/benchmark/dsh-prep-write.ts";
import { ensureDir, randomSuffix, removePath, writeJsonFile } from "../scripts/benchmark/files.ts";
import { loadFinalizeContext } from "../scripts/benchmark/finalize-support.ts";
import { runManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import { buildMasterManifest } from "../scripts/benchmark/snapshot-manifest.ts";
import { computeDatasetHashes, computeHarnessHashes } from "../scripts/benchmark/snapshots.ts";
import type { OverlayEntry } from "../scripts/benchmark/types.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";
import {
  buildDshManifest,
  expectBenchmarkError,
  fakeSnapshotInfo,
  HASH_A,
  TEST_MODEL,
} from "./benchmark-finalize-fixtures.test.ts";

function pilotOverlays(): readonly [OverlayEntry, OverlayEntry, OverlayEntry] {
  const overlay = overlayEntries()[0];
  assert.ok(overlay !== undefined);
  const configOverlay: OverlayEntry = {
    role: "config",
    overlay_id: "config-opencode-go",
    path: "dsh-config/config-opencode-go.cordis.yml",
    sha256: "c".repeat(64),
  };
  const modelOverlay: OverlayEntry = {
    role: "model",
    overlay_id: "model-test-model",
    path: "dsh-config/model-test-model.cordis.yml",
    sha256: "d".repeat(64),
  };
  return [overlay, configOverlay, modelOverlay];
}

function buildPilotSkeleton(): {
  readonly skeleton: Record<string, unknown>;
  readonly master: ReturnType<typeof buildMasterManifest>;
} {
  const master = buildMasterManifest({
    commit: "a".repeat(40),
    tree: "c".repeat(40),
    snapshotId: "snap-test",
    linuxPath: join(REPO_ROOT, "dist", "norma-linux-x64"),
    linuxProbe: { sha256: "b".repeat(64), sizeBytes: 123, version: "norma 0.1.1" },
    now: new Date("2027-01-01T00:00:00.000Z"),
    datasetHashes: computeDatasetHashes(),
    harnessHashes: computeHarnessHashes(),
  });
  const binary: BinarySpec = {
    source: "snapshot",
    name: "norma",
    execPath: "/tmp/norma",
    prefixArgs: [],
    binaryPath: "/tmp/norma",
    binaryPathRecord: "bin/norma",
    sha256: "b".repeat(64),
    sizeBytes: 123,
    version: "norma 0.1.1",
  };
  const skeleton = buildSkeletonManifest({
    options: {
      block: "mcp-tools",
      snapshotId: "snap-test",
      runId: "pilot-run",
      modelsFile: "models.json",
      split: "dev",
    },
    binary,
    model: TEST_MODEL,
    collection: {
      fixtureEntries: [],
      promptsSha: { "MCP-ES-02/rep-1": "e".repeat(64) },
      preparedTasks: [{ task_id: "MCP-ES-02", rep: 1 }],
    },
    master,
    overlays: pilotOverlays(),
  });
  return { skeleton, master };
}

test("DSH dev pilot skeleton keeps snapshot binary with dev split and matches schema", () => {
  const { skeleton, master } = buildPilotSkeleton();
  assert.equal(master.eval_version, "v0.2");
  assert.equal(skeleton["eval_version"], "v0.2");
  assert.equal(skeleton["dev"], true);
  assert.equal(skeleton["binary_source"], "snapshot");
  assert.equal(skeleton["dataset_split"], "dev");
  assert.equal(skeleton["evidence_eligible"], false);
  assert.equal((skeleton["limitations"] as readonly string[]).length > 0, true);
  assert.equal(skeleton["overlay_id"], "agent-no-approve-es");
  assert.deepEqual(
    (skeleton["overlays"] as readonly OverlayEntry[]).map((entry) => entry.role),
    ["mcp", "config", "model"],
  );
  const faithful = {
    ...skeleton,
    status: "completed",
    rubric_scores_sha256: "d".repeat(64),
    gate: { pass: true, failures: [] },
    counts: { tasks: 1 },
  };
  const parsed = runManifestSchema.safeParse(faithful);
  assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues));
  for (const invalid of [
    { ...faithful, binary_source: "dev" },
    { ...faithful, dataset_split: "all" },
    { ...faithful, evidence_eligible: true },
    { ...faithful, snapshot_id: null },
    { ...faithful, block: "fluency" },
  ]) {
    assert.equal(runManifestSchema.safeParse(invalid).success, false);
  }
});

test("prepared_tasks must cover the complete catalog matrix for the block and split", () => {
  const root = join(defaultTmpEvalRoot(), `test-matrix-${randomSuffix()}`);
  const runsDir = join(root, "runs");
  const runId = "matrix-run";
  const manifestPath = join(runsDir, runId, "manifest.json");
  const loadOptions = { block: "mcp-tools" as const, runId, transcripts: "unused", rubricScores: "unused", runsDir };
  try {
    ensureDir(join(runsDir, runId));
    const snapshot = fakeSnapshotInfo("snap-matrix");
    const fullManifest = buildDshManifest({
      runId,
      block: "mcp-tools",
      split: "all",
      snapshot,
      rubricHash: HASH_A,
    });
    assert.equal(runManifestSchema.safeParse(fullManifest).success, true);
    writeJsonFile(manifestPath, fullManifest);
    const fullContext = loadFinalizeContext(loadOptions);
    assert.equal(fullContext.taskIds.length, 24);
    assert.equal(fullContext.manifest.repetitions, 3);
    assert.equal((fullContext.manifest.prepared_tasks ?? []).length, 72);
    const devManifest = buildDshManifest({
      runId,
      block: "mcp-tools",
      split: "dev",
      snapshot,
      rubricHash: HASH_A,
    });
    assert.equal(runManifestSchema.safeParse(devManifest).success, true);
    writeJsonFile(manifestPath, devManifest);
    const devContext = loadFinalizeContext(loadOptions);
    assert.equal(devContext.taskIds.length, 12);
    assert.equal(devContext.taskIds.includes("MCP-ES-03"), false);
    assert.equal(devContext.taskIds.includes("MCP-EN-09"), false);
    assert.equal((devContext.manifest.prepared_tasks ?? []).length, 36);
    assertInvalidPreparedMatrices(manifestPath, loadOptions, fullManifest);
  } finally {
    removePath(root);
  }
});

function assertInvalidPreparedMatrices(
  manifestPath: string,
  loadOptions: Parameters<typeof loadFinalizeContext>[0],
  fullManifest: Record<string, unknown>,
): void {
  const fullPrepared = fullManifest["prepared_tasks"] as readonly Record<string, unknown>[];
  const withoutPrepared = { ...fullManifest };
  delete withoutPrepared["prepared_tasks"];
  const missingRep = fullPrepared.filter((entry) => !(entry["task_id"] === "MCP-EN-09" && entry["rep"] === 3));
  const invalidCases: readonly {
    readonly manifest: Record<string, unknown>;
    readonly pattern: RegExp;
  }[] = [
    {
      manifest: { ...fullManifest, prepared_tasks: [{ task_id: "MCP-ES-02", rep: 1 }] },
      pattern: /missing prepared_tasks entry/u,
    },
    { manifest: withoutPrepared, pattern: /prepared_tasks is required/u },
    {
      manifest: { ...fullManifest, prepared_tasks: [...fullPrepared, fullPrepared[0]] },
      pattern: /duplicate prepared_tasks entry/u,
    },
    { manifest: { ...fullManifest, prepared_tasks: missingRep }, pattern: /MCP-EN-09 rep 3/u },
    {
      manifest: { ...fullManifest, repetitions: 1, prepared_tasks: [{ task_id: "MCP-ES-02", rep: 1 }] },
      pattern: /repetitions must be 3/u,
    },
  ];
  for (const invalidCase of invalidCases) {
    writeJsonFile(manifestPath, invalidCase.manifest);
    const error = expectBenchmarkError(() => loadFinalizeContext(loadOptions), "finalize_tasks_invalid", 3);
    assert.match(JSON.stringify(error.details), invalidCase.pattern);
  }
}
