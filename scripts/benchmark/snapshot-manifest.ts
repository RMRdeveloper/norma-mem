import os from "node:os";
import { basename, relative, resolve } from "node:path";

import { BENCHMARK_VERSION, REPO_ROOT } from "./data.ts";
import { overlayEntries } from "./dsh-overlays.ts";
import { toPosix } from "./files.ts";
import { masterManifestSchema, type MasterManifest } from "./manifest-schema.ts";

export interface BinaryProbe {
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly version: string;
}

export interface MasterManifestInput {
  readonly commit: string;
  readonly tree: string;
  readonly snapshotId: string;
  readonly linuxPath: string;
  readonly linuxProbe: BinaryProbe;
  readonly windowsPath?: string;
  readonly windowsProbe?: BinaryProbe;
  readonly now: Date;
  readonly datasetHashes: Readonly<Record<string, string>>;
  readonly harnessHashes: Readonly<Record<string, string>>;
}

function recordedBinarySource(path: string, repoRoot: string = REPO_ROOT): string {
  const resolved = resolve(path);
  const rel = relative(repoRoot, resolved);
  if (rel === "" || rel.startsWith("..") || resolve(repoRoot, rel) !== resolved) {
    return basename(resolved);
  }
  return toPosix(rel);
}

function binaryEntries(input: MasterManifestInput): readonly Record<string, unknown>[] {
  const entries: Record<string, unknown>[] = [
    {
      platform: "linux-x64",
      name: "norma",
      source: recordedBinarySource(input.linuxPath),
      sha256: input.linuxProbe.sha256,
      size_bytes: input.linuxProbe.sizeBytes,
      embedded_node: "26.15.1",
      build_command: "./scripts/build.sh",
    },
  ];
  if (input.windowsPath !== undefined && input.windowsProbe !== undefined) {
    entries.push({
      platform: "win-x64",
      name: "norma.exe",
      source: recordedBinarySource(input.windowsPath),
      sha256: input.windowsProbe.sha256,
      size_bytes: input.windowsProbe.sizeBytes,
      embedded_node: "26.15.1",
    });
  }
  return entries;
}

function commonDecisions(): readonly string[] {
  return [
    "modelos y hardware (docs/13 §10, decisión abierta 1)",
    "host Windows/WSL y ruta a norma.exe (docs/13 §10, decisión abierta 6)",
    "autorización de publicación de v0.1.1 para M5",
  ];
}

export function buildMasterManifest(input: MasterManifestInput): MasterManifest {
  const decisions = commonDecisions();
  const candidate = {
    schema_version: 1,
    snapshot_id: input.snapshotId,
    created_at: input.now.toISOString(),
    eval_version: BENCHMARK_VERSION,
    package_version: "0.1.1",
    git_commit: input.commit,
    git_tree: input.tree,
    git_dirty: false,
    dataset_sha256: input.datasetHashes,
    harness_sha256: input.harnessHashes,
    binaries: binaryEntries(input),
    environment: {
      harness_node: process.version.slice(1),
      os: os.type(),
      kernel: os.release(),
      arch: os.arch(),
      platform: process.platform,
    },
    overlays: overlayEntries(),
    dsh: {
      version: "0.4.0-rc.2",
      profile: "headless",
      host: null,
      models: null,
      open_decisions: decisions,
    },
    open_decisions: decisions,
  };
  return masterManifestSchema.parse(candidate);
}
