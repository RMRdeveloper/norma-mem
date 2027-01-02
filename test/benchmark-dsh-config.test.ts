import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { loadManifestSchema } from "../scripts/benchmark/data.ts";
import { DSH_CONFIG_FILE } from "../scripts/benchmark/dsh-config-schema.ts";
import { prepareDsh } from "../scripts/benchmark/dsh-prep.ts";
import { isBenchmarkError } from "../scripts/benchmark/errors.ts";
import { ensureDir, sha256File, writeJsonFile, writeTextFile } from "../scripts/benchmark/files.ts";
import { finalizeDsh } from "../scripts/benchmark/finalize.ts";
import { generateManifestSchemaJson, runManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import type { OverlayEntry } from "../scripts/benchmark/types.ts";
import { validateAllData } from "../scripts/benchmark/validate-data.ts";
import { cleanupRoot, setupChainRun, testRoot, withOverlays } from "./benchmark-dsh-config-run.test.ts";
import { writeRubricScores, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import {
  buildDshManifest,
  createSnapshotFixture,
  expectBenchmarkError,
  fakeSnapshotInfo,
  HASH_A,
  OTHER_MODEL_ID,
  TEST_MODEL,
} from "./benchmark-finalize-fixtures.test.ts";

test(
  "finalize-dsh accepts the ordered MCP+config+model chain and preserves roles, primary MCP and hashes",
  { skip: process.platform === "win32" },
  () => {
    const root = testRoot("test-dsh-chain");
    try {
      const fixture = setupChainRun(root);
      const finalized = finalizeDsh(fixture.options);
      const overlays = finalized.manifest.overlays;
      const roles = overlays.map((overlay) => overlay.role);
      const firstConfig = roles.indexOf("config");
      assert.equal(firstConfig > 0, true);
      assert.equal(
        roles.slice(0, firstConfig).every((role) => role === "mcp"),
        true,
      );
      assert.deepEqual(roles.slice(firstConfig), ["config", "model"]);
      const primary = overlays[0];
      assert.ok(primary !== undefined);
      assert.equal(primary.role, "mcp");
      assert.equal(finalized.manifest.overlay_id, primary.overlay_id);
      assert.equal(finalized.manifest.patch_sha256, primary.sha256);
      assert.deepEqual(overlays.at(-2), fixture.overlays.config);
      assert.deepEqual(overlays.at(-1), fixture.overlays.model);
      assert.equal(overlays.at(-1)?.overlay_id, `model-${TEST_MODEL.id}`);
      assert.equal(
        overlays.some((overlay) => overlay.overlay_id === `model-${OTHER_MODEL_ID}`),
        false,
      );
      for (const overlay of [fixture.overlays.config, fixture.overlays.model]) {
        assert.equal(sha256File(join(fixture.snapshot.snapshotDir, overlay.path)), overlay.sha256);
      }
      const stored = JSON.parse(readFileSync(join(fixture.runDir, "manifest.json"), "utf8")) as {
        readonly overlays: readonly OverlayEntry[];
        readonly overlay_id: string;
        readonly patch_sha256: string;
      };
      assert.deepEqual(stored.overlays, overlays);
      assert.equal(stored.overlay_id, primary.overlay_id);
      assert.equal(stored.patch_sha256, primary.sha256);
      assert.equal(existsSync(join(fixture.runDir, "results.json")), true);
    } finally {
      cleanupRoot(root);
    }
  },
);

test(
  "finalize-dsh rejects wrong registered sha256 or tampered config/model overlay files",
  { skip: process.platform === "win32" },
  () => {
    const root = testRoot("test-dsh-sha");
    try {
      const fixture = setupChainRun(root);
      const manifestPath = join(fixture.runDir, "manifest.json");
      const wrongConfigHash = withOverlays(fixture.manifest, (overlays) =>
        overlays.map((overlay): OverlayEntry =>
          overlay.role === "config" ? { ...overlay, sha256: "0".repeat(64) } : overlay,
        ),
      );
      const wrongModelHash = withOverlays(fixture.manifest, (overlays) =>
        overlays.map((overlay): OverlayEntry =>
          overlay.role === "model" ? { ...overlay, sha256: "0".repeat(64) } : overlay,
        ),
      );
      writeJsonFile(manifestPath, wrongConfigHash);
      const configError = expectBenchmarkError(() => finalizeDsh(fixture.options), "finalize_hash_mismatch", 3);
      assert.match(
        JSON.stringify(configError.details),
        /overlay config-opencode-go does not match snapshot dsh-config\.json/u,
      );
      writeJsonFile(manifestPath, wrongModelHash);
      const modelError = expectBenchmarkError(() => finalizeDsh(fixture.options), "finalize_hash_mismatch", 3);
      assert.match(
        JSON.stringify(modelError.details),
        /overlay model-test-model does not match snapshot dsh-config\.json/u,
      );
      writeJsonFile(manifestPath, fixture.manifest);
      const configPath = join(fixture.snapshot.snapshotDir, fixture.overlays.config.path);
      writeTextFile(configPath, `${readFileSync(configPath, "utf8")}tampered\n`);
      const actualError = expectBenchmarkError(() => finalizeDsh(fixture.options), "finalize_hash_mismatch", 3);
      const actualDetails = JSON.stringify(actualError.details);
      assert.match(actualDetails, /config-opencode-go/u);
      assert.match(actualDetails, /actual file hash/u);
      assert.equal(existsSync(join(fixture.runDir, "results.json")), false);
    } finally {
      cleanupRoot(root);
    }
  },
);

test("manifest schema parity and validate-data keep the MCP+config+model overlay contract", () => {
  const report = validateAllData();
  assert.equal(report.ok, true, JSON.stringify(report.errors));
  assert.deepEqual(report.errors, []);
  assert.equal(report.counts["manifest_schema_parity"], 1);
  assert.deepEqual(loadManifestSchema(), generateManifestSchemaJson());
  const manifest = buildDshManifest({
    runId: "schema-chain-run",
    block: "agents",
    split: "all",
    snapshot: fakeSnapshotInfo("snap-schema-chain"),
    rubricHash: HASH_A,
  });
  const mcpOverlays = manifest["overlays"] as readonly OverlayEntry[];
  const configOverlay: OverlayEntry = {
    role: "config",
    overlay_id: "config-opencode-go",
    path: "dsh-config/config-opencode-go.cordis.yml",
    sha256: "b".repeat(64),
  };
  const modelOverlay: OverlayEntry = {
    role: "model",
    overlay_id: "model-test-model",
    path: "dsh-config/model-test-model.cordis.yml",
    sha256: "c".repeat(64),
  };
  assert.equal(
    runManifestSchema.safeParse({ ...manifest, overlays: [...mcpOverlays, configOverlay, modelOverlay] }).success,
    true,
  );
  const invalidOverlay = {
    role: "overlay-ajeno",
    overlay_id: "extranjero",
    path: "dsh-config/extranjero.cordis.yml",
    sha256: "d".repeat(64),
  };
  assert.equal(
    runManifestSchema.safeParse({
      ...manifest,
      overlays: [...mcpOverlays, configOverlay, modelOverlay, invalidOverlay],
    }).success,
    false,
  );
});

test(
  "finalize-dsh keeps accepting MCP-only manifests without dsh-config.json",
  { skip: process.platform === "win32" },
  () => {
    const root = testRoot("test-dsh-legacy");
    try {
      const runsDir = join(root, "runs");
      const runId = "finalize-mcp-only-run";
      const runDir = join(runsDir, runId);
      ensureDir(runDir);
      const snapshot = createSnapshotFixture(runsDir, "snap-mcp-only-test", { includeDshConfig: false });
      assert.equal(existsSync(join(snapshot.snapshotDir, DSH_CONFIG_FILE)), false);
      const externalRoot = join(root, "external-evidence");
      writeTranscripts(join(externalRoot, "transcripts"), "agents", "all");
      const rubric = writeRubricScores({ runDir, runId, block: "agents", split: "all" });
      const manifest = buildDshManifest({ runId, block: "agents", split: "all", snapshot, rubricHash: rubric.hash });
      writeJsonFile(join(runDir, "manifest.json"), manifest);
      const finalized = finalizeDsh({
        block: "agents",
        runId,
        transcripts: externalRoot,
        rubricScores: rubric.path,
        runsDir,
      });
      assert.equal(finalized.manifest.status, "completed");
      assert.equal(finalized.manifest.overlays.length > 0, true);
      assert.equal(
        finalized.manifest.overlays.every((overlay) => overlay.role === "mcp"),
        true,
      );
      const primary = finalized.manifest.overlays[0];
      assert.ok(primary !== undefined);
      assert.equal(finalized.manifest.overlay_id, primary.overlay_id);
      assert.equal(finalized.manifest.patch_sha256, primary.sha256);
    } finally {
      cleanupRoot(root);
    }
  },
);

test(
  "finalize-dsh rejects MCP-only manifests when the snapshot has dsh-config.json",
  { skip: process.platform === "win32" },
  () => {
    const root = testRoot("test-dsh-mcp-only-with-config");
    try {
      const runsDir = join(root, "runs");
      const runId = "finalize-mcp-only-with-config";
      const runDir = join(runsDir, runId);
      ensureDir(runDir);
      const snapshot = createSnapshotFixture(runsDir, "snap-mcp-only-with-config");
      assert.equal(existsSync(join(snapshot.snapshotDir, DSH_CONFIG_FILE)), true);
      const externalRoot = join(root, "external-evidence");
      writeTranscripts(join(externalRoot, "transcripts"), "agents", "all");
      const rubric = writeRubricScores({ runDir, runId, block: "agents", split: "all" });
      const manifest = buildDshManifest({ runId, block: "agents", split: "all", snapshot, rubricHash: rubric.hash });
      assert.equal(
        (manifest["overlays"] as readonly OverlayEntry[]).every((overlay) => overlay.role === "mcp"),
        true,
      );
      writeJsonFile(join(runDir, "manifest.json"), manifest);
      const error = expectBenchmarkError(
        () =>
          finalizeDsh({
            block: "agents",
            runId,
            transcripts: externalRoot,
            rubricScores: rubric.path,
            runsDir,
          }),
        "finalize_hash_mismatch",
        3,
      );
      const details = JSON.stringify(error.details);
      assert.match(details, /MCP -> config -> model/u);
      assert.match(details, /manifest overlays are missing config overlay config-opencode-go/u);
      assert.match(details, /manifest overlays are missing model overlay model-test-model/u);
      assert.equal(existsSync(join(runDir, "results.json")), false);
    } finally {
      cleanupRoot(root);
    }
  },
);

test("prepare-dsh rejects a snapshot without dsh-config.json", { skip: process.platform === "win32" }, async () => {
  const root = testRoot("test-dsh-prepare-missing");
  try {
    const runsDir = join(root, "runs");
    const snapshot = createSnapshotFixture(runsDir, "snap-prepare-missing", { includeDshConfig: false });
    const modelsPath = join(root, "models.json");
    writeJsonFile(modelsPath, TEST_MODEL);
    let raised: unknown;
    try {
      await prepareDsh({
        block: "agents",
        snapshotId: snapshot.snapshotId,
        runId: "prepare-missing-config",
        modelsFile: modelsPath,
        split: "dev",
        runsDir,
      });
    } catch (error) {
      raised = error;
    }
    assert.equal(isBenchmarkError(raised), true);
    if (isBenchmarkError(raised)) {
      assert.equal(raised.code, "dsh_config_invalid");
      assert.equal(raised.exitCode, 3);
      assert.match(JSON.stringify(raised.details), /dsh-config\.json.*missing/u);
    }
    assert.equal(existsSync(join(runsDir, "prepare-missing-config")), false);
  } finally {
    cleanupRoot(root);
  }
});
