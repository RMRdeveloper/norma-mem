import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { EXPECTED_NORMA_VERSION } from "./binary.ts";
import { listDatasetRelativePaths, listHarnessRelativePaths, REPO_ROOT } from "./data.ts";
import { overlayEntries } from "./dsh-overlays.ts";
import { environmentError } from "./errors.ts";
import { removePath, sha256File, writeJsonFile, writeTextFile } from "./files.ts";
import { masterManifestSchema, type MasterManifest } from "./manifest-schema.ts";
import { buildMasterManifest, type BinaryProbe } from "./snapshot-manifest.ts";

const COMMIT_PATTERN = /^[0-9a-f]{40}$/u;

export interface SnapshotInitOptions {
  readonly commit: string;
  readonly linuxBinary: string;
  readonly windowsBinary?: string;
  readonly runsDir?: string;
  readonly now?: Date;
}

export type { BinaryProbe };

export interface SnapshotInitResult {
  readonly snapshotId: string;
  readonly snapshotDir: string;
  readonly masterManifest: MasterManifest;
}

export function gitCommitAndTree(repoRoot: string = REPO_ROOT): {
  readonly commit: string;
  readonly tree: string;
  readonly dirty: boolean;
} {
  const commit = gitOutput(repoRoot, ["rev-parse", "HEAD"]);
  const tree = gitOutput(repoRoot, ["rev-parse", "HEAD^{tree}"]);
  const dirty = gitOutput(repoRoot, ["status", "--porcelain"]) !== "";
  return { commit, tree, dirty };
}

export function assertCleanSnapshotCheckout(
  master: Pick<MasterManifest, "git_commit" | "git_tree">,
  repoRoot: string = REPO_ROOT,
): void {
  const git = gitCommitAndTree(repoRoot);
  if (git.dirty) {
    throw environmentError("snapshot_tree_dirty", "Snapshot operations require a clean git working tree");
  }
  if (git.commit !== master.git_commit) {
    throw environmentError(
      "snapshot_commit_mismatch",
      `HEAD ${git.commit} does not match snapshot commit ${master.git_commit}`,
    );
  }
  if (git.tree !== master.git_tree) {
    throw environmentError(
      "snapshot_tree_mismatch",
      `HEAD tree ${git.tree} does not match snapshot tree ${master.git_tree}`,
    );
  }
}

export function probeBinary(path: string): BinaryProbe {
  if (!existsSync(path)) {
    throw environmentError("binary_missing", `Binary not found: ${path}`);
  }
  const probed = spawnSync(path, ["--version"], { encoding: "utf8", timeout: 15000 });
  if (probed.error !== undefined) {
    throw environmentError("binary_unusable", `Could not execute binary: ${probed.error.message}`, null, probed.error);
  }
  const version = `${probed.stdout ?? ""}`.trim();
  if (probed.status !== 0 || version !== EXPECTED_NORMA_VERSION) {
    throw environmentError(
      "binary_version_mismatch",
      `Expected ${EXPECTED_NORMA_VERSION}, got exit ${String(probed.status)} / ${version}`,
    );
  }
  const sizeBytes = readFileSync(path).byteLength;
  return { sha256: sha256File(path), sizeBytes, version };
}

export function probeSnapshotArtifact(path: string, platform: "linux-x64" | "win-x64"): BinaryProbe {
  if (!existsSync(path)) {
    throw environmentError("binary_missing", `Binary not found: ${path}`);
  }
  const nativePlatform = process.platform === "win32" ? "win-x64" : "linux-x64";
  if (platform !== nativePlatform) {
    return {
      sha256: sha256File(path),
      sizeBytes: readFileSync(path).byteLength,
      version: "not-executed-cross-platform",
    };
  }
  return probeBinary(path);
}

function gitOutput(repoRoot: string, args: readonly string[]): string {
  const result = spawnSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (result.status !== 0) {
    throw environmentError("git_command_failed", `git ${args.join(" ")} failed`, {
      stderr: `${result.stderr ?? ""}`.slice(0, 300),
    });
  }
  return `${result.stdout ?? ""}`.trim();
}

export function computeHashMap(paths: readonly string[], root: string = REPO_ROOT): Readonly<Record<string, string>> {
  const entries: [string, string][] = [];
  for (const relativePath of [...paths].toSorted()) {
    const absolute = join(root, relativePath);
    if (!existsSync(absolute)) {
      throw environmentError("snapshot_file_missing", `Required snapshot file is missing: ${relativePath}`);
    }
    entries.push([relativePath, sha256File(absolute)]);
  }
  return Object.fromEntries(entries);
}

export function computeDatasetHashes(root: string = REPO_ROOT): Readonly<Record<string, string>> {
  return computeHashMap(listDatasetRelativePaths(), root);
}

export function computeHarnessHashes(root: string = REPO_ROOT): Readonly<Record<string, string>> {
  return computeHashMap(listHarnessRelativePaths(), root);
}

export function verifyWorkingTree(commit: string, repoRoot: string): { readonly tree: string } {
  const status = gitOutput(repoRoot, ["status", "--porcelain"]);
  if (status !== "") {
    throw environmentError("snapshot_tree_dirty", "Snapshot init requires a clean git working tree");
  }
  const head = gitOutput(repoRoot, ["rev-parse", "HEAD"]);
  if (head !== commit) {
    throw environmentError("snapshot_commit_mismatch", `HEAD ${head} does not match --commit ${commit}`);
  }
  return { tree: gitOutput(repoRoot, ["rev-parse", "HEAD^{tree}"]) };
}

function copySnapshotBinary(sourcePath: string, destinationPath: string, platform: "linux-x64" | "win-x64"): void {
  copyFileSync(sourcePath, destinationPath);
  if (platform === "linux-x64") {
    chmodSync(destinationPath, 0o755);
  }
}

export function snapshotInit(options: SnapshotInitOptions): SnapshotInitResult {
  if (!COMMIT_PATTERN.test(options.commit)) {
    throw environmentError("snapshot_invalid_commit", "--commit must be a 40-character lowercase git SHA");
  }
  const linuxPath = resolve(options.linuxBinary);
  const linuxProbe = probeSnapshotArtifact(linuxPath, "linux-x64");
  const windowsPath = options.windowsBinary === undefined ? undefined : resolve(options.windowsBinary);
  const windowsProbe = windowsPath === undefined ? undefined : probeSnapshotArtifact(windowsPath, "win-x64");
  const git = verifyWorkingTree(options.commit, REPO_ROOT);
  const snapshotId = `snap-${options.commit.slice(0, 12)}-${linuxProbe.sha256.slice(0, 8)}`;
  const runsDir = options.runsDir === undefined ? join(REPO_ROOT, "benchmarks", "runs") : resolve(options.runsDir);
  const snapshotDir = join(runsDir, "_snapshots", snapshotId);
  if (existsSync(snapshotDir)) {
    throw environmentError("snapshot_exists", `Snapshot already exists and is immutable: ${snapshotId}`);
  }
  const now = options.now ?? new Date();
  try {
    mkdirSync(join(snapshotDir, "bin"), { recursive: true });
    copySnapshotBinary(linuxPath, join(snapshotDir, "bin", "norma"), "linux-x64");
    if (windowsPath !== undefined) {
      copySnapshotBinary(windowsPath, join(snapshotDir, "bin", "norma.exe"), "win-x64");
    }
    const master = buildMasterManifest({
      commit: options.commit,
      tree: git.tree,
      snapshotId,
      linuxPath,
      linuxProbe,
      now,
      datasetHashes: computeDatasetHashes(),
      harnessHashes: computeHarnessHashes(),
      ...(windowsPath === undefined || windowsProbe === undefined ? {} : { windowsPath, windowsProbe }),
    });
    writeJsonFile(join(snapshotDir, "master-manifest.json"), master);
    writeJsonFile(join(snapshotDir, "hashes.json"), {
      dataset_sha256: master.dataset_sha256,
      harness_sha256: master.harness_sha256,
      overlays: master.overlays.map((overlay) => ({ path: overlay.path, sha256: overlay.sha256 })),
    });
    writeTextFile(
      join(snapshotDir, "README.txt"),
      `${snapshotId}\ncommit ${master.git_commit}\nbinary ${master.binaries[0]?.sha256 ?? ""}\n`,
    );
    return { snapshotId, snapshotDir, masterManifest: master };
  } catch (error) {
    removePath(snapshotDir);
    throw error;
  }
}

function mapsEqual(left: Readonly<Record<string, string>>, right: Readonly<Record<string, string>>): boolean {
  const leftKeys = Object.keys(left).toSorted();
  const rightKeys = Object.keys(right).toSorted();
  if (JSON.stringify(leftKeys) !== JSON.stringify(rightKeys)) {
    return false;
  }
  return leftKeys.every((key) => left[key] === right[key]);
}

export function readMasterManifest(snapshotDir: string): MasterManifest {
  const path = join(snapshotDir, "master-manifest.json");
  if (!existsSync(path)) {
    throw environmentError("snapshot_missing", "Snapshot master-manifest.json is missing");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch (error) {
    throw environmentError("snapshot_invalid_manifest", "Snapshot master manifest is not valid JSON", null, error);
  }
  const result = masterManifestSchema.safeParse(parsed);
  if (!result.success) {
    throw environmentError("snapshot_invalid_manifest", "Snapshot master manifest failed schema validation", {
      issues: result.error.issues.map((issue) => issue.message),
    });
  }
  return result.data;
}

export function verifySnapshot(snapshotDir: string, repoRoot: string = REPO_ROOT): MasterManifest {
  const master = readMasterManifest(snapshotDir);
  const currentDataset = computeDatasetHashes(repoRoot);
  if (!mapsEqual(master.dataset_sha256, currentDataset)) {
    throw environmentError("snapshot_dataset_mismatch", "Dataset files changed since snapshot creation");
  }
  const currentHarness = computeHarnessHashes(repoRoot);
  if (!mapsEqual(master.harness_sha256, currentHarness)) {
    throw environmentError("snapshot_harness_mismatch", "Harness files changed since snapshot creation");
  }
  for (const binary of master.binaries) {
    const path = join(snapshotDir, "bin", binary.name);
    if (!existsSync(path)) {
      throw environmentError("snapshot_binary_missing", `Snapshot binary missing: ${binary.name}`);
    }
    const content = readFileSync(path);
    if (content.byteLength !== binary.size_bytes || sha256File(path) !== binary.sha256) {
      throw environmentError("snapshot_binary_hash_mismatch", `Snapshot binary hash mismatch: ${binary.name}`);
    }
    const expectedPlatform = process.platform === "win32" ? "win-x64" : "linux-x64";
    if (binary.platform === expectedPlatform) {
      probeBinary(path);
    }
  }
  const expectedOverlays = overlayEntries();
  if (JSON.stringify(master.overlays) !== JSON.stringify(expectedOverlays)) {
    throw environmentError("snapshot_overlay_mismatch", "Overlay hashes changed since snapshot creation");
  }
  return master;
}

export function snapshotDirFor(runsDir: string, snapshotId: string): string {
  return join(resolve(runsDir), "_snapshots", snapshotId);
}

export interface LocateSnapshotInput {
  readonly runsDir: string;
  readonly snapshotId: string;
  readonly officialRunsDir?: string;
}

export function locateSnapshot(input: LocateSnapshotInput): string {
  const localCandidate = snapshotDirFor(input.runsDir, input.snapshotId);
  if (existsSync(localCandidate)) {
    return localCandidate;
  }
  const officialCandidate = snapshotDirFor(
    input.officialRunsDir ?? join(REPO_ROOT, "benchmarks", "runs"),
    input.snapshotId,
  );
  if (existsSync(officialCandidate)) {
    return officialCandidate;
  }
  throw environmentError("snapshot_missing", `Snapshot ${input.snapshotId} was not found in runs-dir`);
}
