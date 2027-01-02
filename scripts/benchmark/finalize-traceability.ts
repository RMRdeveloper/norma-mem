import { join } from "node:path";

import { EXPECTED_NORMA_VERSION } from "./binary.ts";
import { hashMapsEqual } from "./hash-map.ts";
import type { MasterManifest, RunManifest } from "./manifest-schema.ts";
import { locateSnapshot, probeBinary, verifySnapshot } from "./snapshots.ts";

const LINUX_PLATFORM = "linux-x64";
const WINDOWS_PLATFORM = "win-x64";
const BINARY_PLATFORMS: Readonly<Record<string, string>> = {
  norma: LINUX_PLATFORM,
  "norma.exe": WINDOWS_PLATFORM,
};
const NATIVE_HOST_PLATFORM = process.platform === "win32" ? WINDOWS_PLATFORM : LINUX_PLATFORM;

function expectedBinaryPlatform(binaryName: string): string | null {
  return BINARY_PLATFORMS[binaryName] ?? null;
}

function verifyBinaryEntry(manifest: RunManifest, entry: MasterManifest["binaries"][number]): readonly string[] {
  const errors: string[] = [];
  if (entry.sha256 !== manifest.binary_sha256) {
    errors.push("binary_sha256 does not match snapshot master-manifest.json");
  }
  if (entry.size_bytes !== manifest.binary_size_bytes) {
    errors.push("binary_size_bytes does not match snapshot master-manifest.json");
  }
  const expectedPlatform = expectedBinaryPlatform(manifest.binary_name);
  if (expectedPlatform === null) {
    errors.push(`unknown binary name ${manifest.binary_name}`);
  } else if (entry.platform !== expectedPlatform) {
    errors.push(`binary platform ${entry.platform} does not match binary name ${manifest.binary_name}`);
  }
  return errors;
}

function verifyFrozenBinaryFile(input: {
  readonly manifest: RunManifest;
  readonly entry: MasterManifest["binaries"][number];
  readonly snapshotDir: string;
}): readonly string[] {
  const { manifest, entry, snapshotDir } = input;
  if (entry.platform !== NATIVE_HOST_PLATFORM) {
    return [`binary platform ${entry.platform} cannot be verified on host ${NATIVE_HOST_PLATFORM}`];
  }
  try {
    const probed = probeBinary(join(snapshotDir, "bin", entry.name));
    const errors: string[] = [];
    if (probed.sha256 !== manifest.binary_sha256 || probed.sizeBytes !== manifest.binary_size_bytes) {
      errors.push("frozen snapshot binary file does not match manifest hash/size");
    }
    if (probed.version !== manifest.binary_version || probed.version !== EXPECTED_NORMA_VERSION) {
      errors.push("binary_version does not match frozen snapshot binary --version");
    }
    return errors;
  } catch (error) {
    return [error instanceof Error ? error.message : "frozen snapshot binary verification failed"];
  }
}

function verifyBinaryTraceability(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly snapshotDir: string;
}): readonly string[] {
  const { manifest, master, snapshotDir } = input;
  const errors = manifest.binary_source === "snapshot" ? [] : ["DSH manifest binary_source must be snapshot"];
  const entry = master.binaries.find((binary) => binary.name === manifest.binary_name);
  if (entry === undefined) {
    return [...errors, `binary ${manifest.binary_name} is not registered in snapshot master-manifest.json`];
  }
  return [
    ...errors,
    ...verifyBinaryEntry(manifest, entry),
    ...verifyFrozenBinaryFile({ manifest, entry, snapshotDir }),
  ];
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

function verifySnapshotFields(manifest: RunManifest, master: MasterManifest): readonly string[] {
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
  if (!hashMapsEqual(manifest.dataset_sha256, master.dataset_sha256)) {
    errors.push("dataset_sha256 does not match snapshot master-manifest.json");
  }
  if (!hashMapsEqual(manifest.harness_sha256, master.harness_sha256)) {
    errors.push("harness_sha256 does not match snapshot master-manifest.json");
  }
  return errors;
}

function verifyManifestTraceability(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly snapshotDir: string;
}): readonly string[] {
  return [
    ...verifySnapshotFields(input.manifest, input.master),
    ...verifyOverlayTraceability(input.manifest, input.master),
    ...verifyBinaryTraceability({
      manifest: input.manifest,
      master: input.master,
      snapshotDir: input.snapshotDir,
    }),
  ];
}

interface VerifiedSnapshot {
  readonly snapshotDir: string;
  readonly master: MasterManifest;
}

function locateVerifiedSnapshot(input: {
  readonly runsDir: string;
  readonly snapshotId: string;
  readonly officialRunsDir?: string;
}): VerifiedSnapshot {
  const snapshotDir = locateSnapshot({
    runsDir: input.runsDir,
    snapshotId: input.snapshotId,
    ...(input.officialRunsDir === undefined ? {} : { officialRunsDir: input.officialRunsDir }),
  });
  return { snapshotDir, master: verifySnapshot(snapshotDir) };
}

export function verifySnapshotBinding(input: {
  readonly manifest: RunManifest;
  readonly runsDir: string;
  readonly officialRunsDir?: string;
}): readonly string[] {
  if (input.manifest.snapshot_id === null) {
    return ["snapshot_id is required for finalized DSH evidence"];
  }
  let verified: VerifiedSnapshot;
  try {
    verified = locateVerifiedSnapshot({
      runsDir: input.runsDir,
      snapshotId: input.manifest.snapshot_id,
      ...(input.officialRunsDir === undefined ? {} : { officialRunsDir: input.officialRunsDir }),
    });
  } catch (error) {
    return [error instanceof Error ? error.message : "snapshot verification failed"];
  }
  return verifyManifestTraceability({
    manifest: input.manifest,
    master: verified.master,
    snapshotDir: verified.snapshotDir,
  });
}
