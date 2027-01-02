import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { readDshConfig } from "../scripts/benchmark/dsh-config-schema.ts";
import { ensureDir, randomSuffix, removePath, writeJsonFile } from "../scripts/benchmark/files.ts";
import { finalizeDsh } from "../scripts/benchmark/finalize.ts";
import type { OverlayEntry } from "../scripts/benchmark/types.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";
import { writeRubricScores, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import {
  buildDshManifest,
  createSnapshotFixture,
  expectBenchmarkError,
  OTHER_MODEL_ID,
  TEST_MODEL,
  type PhysicalSnapshot,
} from "./benchmark-finalize-fixtures.test.ts";

export interface ChainOverlays {
  readonly config: OverlayEntry;
  readonly model: OverlayEntry;
  readonly otherModel: OverlayEntry;
}

export function fixtureChainOverlays(snapshotDir: string): ChainOverlays {
  const readResult = readDshConfig(snapshotDir);
  assert.deepEqual(readResult.errors, []);
  assert.ok(readResult.config !== null);
  const config = readResult.config.overlays.find((overlay) => overlay.role === "config");
  const model = readResult.config.overlays.find((overlay) => overlay.overlay_id === `model-${TEST_MODEL.id}`);
  const otherModel = readResult.config.overlays.find((overlay) => overlay.overlay_id === `model-${OTHER_MODEL_ID}`);
  assert.ok(config !== undefined && model !== undefined && otherModel !== undefined);
  return { config, model, otherModel };
}

export interface ChainRunFixture {
  readonly runsDir: string;
  readonly runId: string;
  readonly runDir: string;
  readonly externalRoot: string;
  readonly snapshot: PhysicalSnapshot;
  readonly rubric: { readonly path: string; readonly hash: string };
  readonly manifest: Record<string, unknown>;
  readonly options: Parameters<typeof finalizeDsh>[0];
  readonly overlays: ChainOverlays;
}

export function setupChainRun(root: string): ChainRunFixture {
  const runsDir = join(root, "runs");
  const runId = "finalize-chain-run";
  const runDir = join(runsDir, runId);
  ensureDir(runDir);
  const snapshot = createSnapshotFixture(runsDir, "snap-chain-test");
  const externalRoot = join(root, "external-evidence");
  writeTranscripts(join(externalRoot, "transcripts"), "agents", "all");
  const rubric = writeRubricScores({ runDir, runId, block: "agents", split: "all" });
  const baseManifest = buildDshManifest({
    runId,
    block: "agents",
    split: "all",
    snapshot,
    rubricHash: rubric.hash,
  });
  const overlays = fixtureChainOverlays(snapshot.snapshotDir);
  const mcpOverlays = baseManifest["overlays"] as readonly OverlayEntry[];
  const manifest = { ...baseManifest, overlays: [...mcpOverlays, overlays.config, overlays.model] };
  writeJsonFile(join(runDir, "manifest.json"), manifest);
  const options = {
    block: "agents" as const,
    runId,
    transcripts: externalRoot,
    rubricScores: rubric.path,
    runsDir,
  };
  return { runsDir, runId, runDir, externalRoot, snapshot, rubric, manifest, options, overlays };
}

export function withOverlays(
  manifest: Record<string, unknown>,
  update: (overlays: readonly OverlayEntry[]) => readonly OverlayEntry[],
): Record<string, unknown> {
  return { ...manifest, overlays: update(manifest["overlays"] as readonly OverlayEntry[]) };
}

export function rejectedChainDetails(input: {
  readonly fixture: ChainRunFixture;
  readonly manifest: Record<string, unknown>;
}): string {
  writeJsonFile(join(input.fixture.runDir, "manifest.json"), input.manifest);
  const error = expectBenchmarkError(() => finalizeDsh(input.fixture.options), "finalize_hash_mismatch", 3);
  assert.equal(existsSync(join(input.fixture.runDir, "results.json")), false);
  return JSON.stringify(error.details);
}

export function cleanupRoot(root: string): void {
  removePath(root);
}

export function testRoot(prefix: string): string {
  return join(defaultTmpEvalRoot(), `${prefix}-${randomSuffix()}`);
}
