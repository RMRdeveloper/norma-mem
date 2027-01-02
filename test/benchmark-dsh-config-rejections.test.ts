import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { DSH_CONFIG_FILE } from "../scripts/benchmark/dsh-config-schema.ts";
import { verifyOverlayFileHash } from "../scripts/benchmark/dsh-config.ts";
import { ensureDir, removePath, sha256File, writeJsonFile, writeTextFile } from "../scripts/benchmark/files.ts";
import type { OverlayEntry } from "../scripts/benchmark/types.ts";
import { OTHER_MODEL_ID, TEST_MODEL } from "./benchmark-dsh-config-fixture.test.ts";
import {
  cleanupRoot,
  rejectedChainDetails,
  setupChainRun,
  testRoot,
  withOverlays,
  type ChainRunFixture,
} from "./benchmark-dsh-config-run.test.ts";

function foreignConfigOverlay(): OverlayEntry {
  return {
    role: "config",
    overlay_id: "config-ajeno",
    path: "dsh-config/ajeno.cordis.yml",
    sha256: "1".repeat(64),
  };
}

function swappedChain(overlays: readonly OverlayEntry[]): readonly OverlayEntry[] {
  const configOverlay = overlays.at(-2);
  const modelOverlay = overlays.at(-1);
  if (configOverlay === undefined || modelOverlay === undefined) {
    return overlays;
  }
  return [...overlays.slice(0, -2), modelOverlay, configOverlay];
}

function checkUnregisteredOverlays(fixture: ChainRunFixture): void {
  const foreign = foreignConfigOverlay();
  const replaced = withOverlays(fixture.manifest, (overlays) =>
    overlays.map((overlay): OverlayEntry => (overlay.role === "config" ? foreign : overlay)),
  );
  const replacedDetails = rejectedChainDetails({ fixture, manifest: replaced });
  assert.match(replacedDetails, /overlay config-ajeno is not registered in snapshot dsh-config\.json/u);
  const appendedDetails = rejectedChainDetails({
    fixture,
    manifest: withOverlays(fixture.manifest, (overlays) => [...overlays, foreign]),
  });
  assert.match(appendedDetails, /overlay config-ajeno is not registered in snapshot dsh-config\.json/u);
  assert.match(appendedDetails, /unexpected extra overlay config-ajeno/u);
}

function checkOrderAndRole(fixture: ChainRunFixture): void {
  const orderDetails = rejectedChainDetails({
    fixture,
    manifest: withOverlays(fixture.manifest, swappedChain),
  });
  assert.match(orderDetails, /MCP -> config -> model/u);
  const wrongRole = withOverlays(fixture.manifest, (overlays) =>
    overlays.map((overlay): OverlayEntry => (overlay.role === "config" ? { ...overlay, role: "model" } : overlay)),
  );
  const roleDetails = rejectedChainDetails({ fixture, manifest: wrongRole });
  assert.match(roleDetails, /overlay config-opencode-go does not match snapshot dsh-config\.json/u);
  assert.match(roleDetails, /expected config/u);
}

function checkWrongModel(fixture: ChainRunFixture): void {
  const wrongModelOverlay = withOverlays(fixture.manifest, (overlays) =>
    overlays.map((overlay): OverlayEntry => (overlay.role === "model" ? fixture.overlays.otherModel : overlay)),
  );
  const wrongModelDetails = rejectedChainDetails({ fixture, manifest: wrongModelOverlay });
  assert.match(wrongModelDetails, /manifest model overlay must be model-test-model for model test-model/u);
  const otherModelManifest = {
    ...fixture.manifest,
    model: { ...TEST_MODEL, id: OTHER_MODEL_ID },
    models: [{ ...TEST_MODEL, id: OTHER_MODEL_ID }],
  };
  const declaredModelDetails = rejectedChainDetails({ fixture, manifest: otherModelManifest });
  assert.match(declaredModelDetails, /manifest model overlay must be model-other-model for model other-model/u);
  const modelsMismatch = { ...fixture.manifest, models: [{ ...TEST_MODEL, id: OTHER_MODEL_ID }] };
  const mismatchDetails = rejectedChainDetails({ fixture, manifest: modelsMismatch });
  assert.match(mismatchDetails, /manifest\.models does not include declared model test-model/u);
}

function checkConfigFileFailures(fixture: ChainRunFixture): void {
  const configPath = join(fixture.snapshot.snapshotDir, DSH_CONFIG_FILE);
  const savedConfig = readFileSync(configPath, "utf8");
  removePath(configPath);
  try {
    const missingDetails = rejectedChainDetails({ fixture, manifest: fixture.manifest });
    assert.match(missingDetails, /dsh-config\.json.*missing/u);
  } finally {
    writeTextFile(configPath, savedConfig);
  }
  writeJsonFile(configPath, { schema_version: 1, snapshot_id: fixture.snapshot.snapshotId });
  const invalidDetails = rejectedChainDetails({ fixture, manifest: fixture.manifest });
  assert.match(invalidDetails, /dsh-config\.json is invalid/u);
  writeTextFile(configPath, savedConfig);
  const rawConfig = JSON.parse(savedConfig) as Record<string, unknown>;
  writeJsonFile(configPath, { ...rawConfig, snapshot_id: "snap-otro" });
  const snapshotMismatchDetails = rejectedChainDetails({ fixture, manifest: fixture.manifest });
  assert.match(snapshotMismatchDetails, /snapshot_id snap-otro does not match snapshot snap-chain-test/u);
  writeTextFile(configPath, savedConfig);
}

test("finalize-dsh rejects unregistered or extra config/model overlays", { skip: process.platform === "win32" }, () => {
  const root = testRoot("test-dsh-unregistered");
  try {
    checkUnregisteredOverlays(setupChainRun(root));
  } finally {
    cleanupRoot(root);
  }
});

test(
  "finalize-dsh rejects mis-ordered or mis-roled config/model overlays",
  { skip: process.platform === "win32" },
  () => {
    const root = testRoot("test-dsh-order");
    try {
      checkOrderAndRole(setupChainRun(root));
    } finally {
      cleanupRoot(root);
    }
  },
);

test(
  "finalize-dsh rejects model overlay and model declaration mismatches",
  { skip: process.platform === "win32" },
  () => {
    const root = testRoot("test-dsh-model");
    try {
      checkWrongModel(setupChainRun(root));
    } finally {
      cleanupRoot(root);
    }
  },
);

test(
  "finalize-dsh rejects missing, invalid or snapshot-mismatched dsh-config.json",
  { skip: process.platform === "win32" },
  () => {
    const root = testRoot("test-dsh-config-file");
    try {
      checkConfigFileFailures(setupChainRun(root));
    } finally {
      cleanupRoot(root);
    }
  },
);

test("verifyOverlayFileHash accepts dotted names inside the snapshot and rejects escapes", () => {
  const root = testRoot("test-dsh-file-boundary");
  try {
    const snapshotDir = join(root, "snapshot");
    ensureDir(snapshotDir);
    const dottedPath = join(snapshotDir, "..overlay.yml");
    writeTextFile(dottedPath, "dotted\n");
    const dotted: OverlayEntry = {
      role: "config",
      overlay_id: "dotted",
      path: "..overlay.yml",
      sha256: sha256File(dottedPath),
    };
    assert.deepEqual(verifyOverlayFileHash({ snapshotDir, overlay: dotted }), []);
    const outsidePath = join(root, "outside.yml");
    writeTextFile(outsidePath, "outside\n");
    const outside: OverlayEntry = {
      role: "config",
      overlay_id: "outside",
      path: outsidePath,
      sha256: sha256File(outsidePath),
    };
    const outsideErrors = verifyOverlayFileHash({ snapshotDir, overlay: outside });
    assert.equal(outsideErrors.length, 1);
    assert.match(outsideErrors[0] ?? "", /outside the snapshot directory/u);
  } finally {
    cleanupRoot(root);
  }
});
