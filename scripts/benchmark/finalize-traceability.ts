import { join } from "node:path";

import { EXPECTED_NORMA_VERSION } from "./binary.ts";
import type { MasterManifest, RunManifest } from "./manifest-schema.ts";
import { probeBinary, snapshotDirFor } from "./snapshots.ts";

function mapsEqual(left: Readonly<Record<string, string>>, right: Readonly<Record<string, string>>): boolean {
  const leftKeys = Object.keys(left).toSorted();
  const rightKeys = Object.keys(right).toSorted();
  return JSON.stringify(leftKeys) === JSON.stringify(rightKeys) && leftKeys.every((key) => left[key] === right[key]);
}

function verifyBinaryTraceability(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly snapshotDir: string;
}): readonly string[] {
  const { manifest, master, snapshotDir } = input;
  const errors: string[] = [];
  if (manifest.binary_source !== "snapshot") {
    errors.push("DSH manifest binary_source must be snapshot");
  }
  const entry = master.binaries.find((binary) => binary.name === manifest.binary_name);
  if (entry === undefined) {
    errors.push(`binary ${manifest.binary_name} is not registered in snapshot master-manifest.json`);
    return errors;
  }
  if (entry.sha256 !== manifest.binary_sha256) {
    errors.push("binary_sha256 does not match snapshot master-manifest.json");
  }
  if (entry.size_bytes !== manifest.binary_size_bytes) {
    errors.push("binary_size_bytes does not match snapshot master-manifest.json");
  }
  const expectedPlatform =
    manifest.binary_name === "norma" ? "linux-x64" : manifest.binary_name === "norma.exe" ? "win-x64" : null;
  if (expectedPlatform === null) {
    errors.push(`unknown binary name ${manifest.binary_name}`);
  } else if (entry.platform !== expectedPlatform) {
    errors.push(`binary platform ${entry.platform} does not match binary name ${manifest.binary_name}`);
  }
  const nativePlatform = process.platform === "win32" ? "win-x64" : "linux-x64";
  if (entry.platform !== nativePlatform) {
    errors.push(`binary platform ${entry.platform} cannot be verified on host ${nativePlatform}`);
    return errors;
  }
  try {
    const probed = probeBinary(join(snapshotDir, "bin", entry.name));
    if (probed.sha256 !== manifest.binary_sha256 || probed.sizeBytes !== manifest.binary_size_bytes) {
      errors.push("frozen snapshot binary file does not match manifest hash/size");
    }
    if (probed.version !== manifest.binary_version || probed.version !== EXPECTED_NORMA_VERSION) {
      errors.push("binary_version does not match frozen snapshot binary --version");
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "frozen snapshot binary verification failed");
  }
  return errors;
}

function verifyOverlayTraceability(manifest: RunManifest, master: MasterManifest): readonly string[] {
  const errors: string[] = [];
  if (manifest.overlays.length === 0) {
    errors.push("overlays list must not be empty in a finalized DSH manifest");
  }
  for (const overlay of manifest.overlays) {
    const masterOverlay = master.overlays.find((candidate) => candidate.overlay_id === overlay.overlay_id);
    if (masterOverlay === undefined) {
      errors.push(`overlay ${overlay.overlay_id} is not registered in snapshot master-manifest.json`);
    } else if (JSON.stringify(overlay) !== JSON.stringify(masterOverlay)) {
      errors.push(`overlay ${overlay.overlay_id} does not match snapshot master-manifest.json`);
    }
  }
  const primary = manifest.overlays.find((overlay) => overlay.overlay_id === manifest.overlay_id);
  if (primary === undefined || primary.sha256 !== manifest.patch_sha256) {
    errors.push("primary overlay_id/patch_sha256 does not match overlays list");
  }
  return errors;
}

export function verifyManifestTraceability(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly runsDir: string;
}): readonly string[] {
  const { manifest, master, runsDir } = input;
  const errors: string[] = [];
  if (master.snapshot_id !== manifest.snapshot_id) {
    errors.push("snapshot_id does not match snapshot master-manifest.json");
  }
  if (master.git_commit !== manifest.git_commit) {
    errors.push("git_commit does not match snapshot master-manifest.json");
  }
  if (master.git_tree !== manifest.git_tree) {
    errors.push("git_tree does not match snapshot master-manifest.json");
  }
  if (!mapsEqual(manifest.dataset_sha256, master.dataset_sha256)) {
    errors.push("dataset_sha256 does not match snapshot master-manifest.json");
  }
  if (!mapsEqual(manifest.harness_sha256, master.harness_sha256)) {
    errors.push("harness_sha256 does not match snapshot master-manifest.json");
  }
  errors.push(...verifyOverlayTraceability(manifest, master));
  if (manifest.snapshot_id === null) {
    errors.push("snapshot_id is required for traceability");
    return errors;
  }
  const snapshotDir = snapshotDirFor(runsDir, manifest.snapshot_id);
  errors.push(...verifyBinaryTraceability({ manifest, master, snapshotDir }));
  return errors;
}
