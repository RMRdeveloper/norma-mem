import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";

import { createDevBinary, verifyBinarySpec } from "../scripts/benchmark/binary.ts";
import { REPO_ROOT } from "../scripts/benchmark/data.ts";
import { isBenchmarkError } from "../scripts/benchmark/errors.ts";
import { ensureDir, randomSuffix, removePath, writeTextFile } from "../scripts/benchmark/files.ts";
import { buildBinarySpec, resolveExecution } from "../scripts/benchmark/run-deterministic-support.ts";
import { buildManifest, type ManifestInput } from "../scripts/benchmark/run-manifest.ts";
import { assertCleanSnapshotCheckout, gitCommitAndTree } from "../scripts/benchmark/snapshots.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";

test("dev execution keeps the default bundle execPath and prefixArgs", () => {
  const tempRuns = join(defaultTmpEvalRoot(), `test-dev-bundle-${randomSuffix()}`);
  try {
    const execution = resolveExecution({ block: "integrity", dev: true, goldenOnly: false, runsDir: tempRuns });
    assert.equal(execution.execPath, process.execPath);
    const spec = buildBinarySpec(execution);
    assert.equal(spec.execPath, process.execPath);
    assert.ok(spec.prefixArgs.includes(resolve(REPO_ROOT, "dist", "norma.cjs")));
  } finally {
    removePath(tempRuns);
  }
});

test(
  "--dev --binary preserves the executable execPath and prefixArgs of a non-bundle binary",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-dev-seal-${randomSuffix()}`);
    try {
      ensureDir(root);
      const executable = join(root, "norma-seal");
      writeTextFile(executable, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo "norma 0.1.1"; fi\n');
      chmodSync(executable, 0o755);
      const tempRuns = join(root, "runs");
      const binary = createDevBinary(executable);
      assert.equal(binary.execPath, resolve(executable));
      assert.deepEqual(binary.prefixArgs, []);
      const execution = resolveExecution({
        block: "integrity",
        dev: true,
        goldenOnly: false,
        runsDir: tempRuns,
        binaryArg: executable,
      });
      assert.equal(execution.execPath, resolve(executable));
      assert.deepEqual(execution.prefixArgs, []);
      const spec = buildBinarySpec(execution);
      assert.equal(spec.execPath, resolve(executable));
      assert.equal(spec.binaryPath, resolve(executable));
      assert.deepEqual(spec.prefixArgs, []);
      assert.doesNotThrow(() => verifyBinarySpec(spec));
    } finally {
      removePath(root);
    }
  },
);

test("manifest records real git_dirty state and rejects dirty working trees", () => {
  const tempRuns = join(defaultTmpEvalRoot(), `test-manifest-git-${randomSuffix()}`);
  try {
    const options = { block: "integrity", dev: true, goldenOnly: false, runsDir: tempRuns } as const;
    const execution = resolveExecution(options);
    const input: ManifestInput = {
      options,
      execution,
      runId: "manifest-git-test",
      mode: "full",
      evidenceEligible: false,
      datasetSplit: "all",
      limitations: ["test limitation"],
      gate: { pass: true, failures: [] },
      counts: {},
      seed: null,
      repetitions: 3,
      rubricSha256: {},
      overlays: [],
      startedAt: "2027-01-01T00:00:00.000Z",
      finishedAt: "2027-01-01T00:00:01.000Z",
      status: "completed",
      error: null,
    };
    const clean = buildManifest(input, { commit: "b".repeat(40), tree: "c".repeat(40), dirty: false });
    assert.equal(clean.git_commit, "b".repeat(40));
    assert.equal(clean.git_tree, "c".repeat(40));
    assert.equal(clean.git_dirty, false);
    assert.throws(
      () => buildManifest(input, { commit: "b".repeat(40), tree: "c".repeat(40), dirty: true }),
      (error: unknown) => isBenchmarkError(error) && error.code === "manifest_dirty_tree" && error.exitCode === 3,
    );
  } finally {
    removePath(tempRuns);
  }
});

test("official snapshot checkout requires clean tree and matching HEAD commit and tree", () => {
  const root = join(defaultTmpEvalRoot(), `test-git-state-${randomSuffix()}`);
  const repo = join(root, "repo");
  const runGit = (args: readonly string[]): string => {
    const gitProcess = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
    assert.equal(gitProcess.status, 0, gitProcess.stderr);
    return `${gitProcess.stdout ?? ""}`.trim();
  };
  try {
    ensureDir(repo);
    runGit(["init", "-q"]);
    runGit(["config", "user.email", "fixture@example.invalid"]);
    runGit(["config", "user.name", "Fixture"]);
    writeTextFile(join(repo, "archivo.txt"), "uno\n");
    runGit(["add", "."]);
    runGit(["commit", "-q", "-m", "inicial"]);
    const git = gitCommitAndTree(repo);
    assert.equal(git.dirty, false);
    assert.doesNotThrow(() => assertCleanSnapshotCheckout({ git_commit: git.commit, git_tree: git.tree }, repo));
    writeTextFile(join(repo, "sin-rastrear.txt"), "sucio\n");
    assert.throws(
      () => assertCleanSnapshotCheckout({ git_commit: git.commit, git_tree: git.tree }, repo),
      (error: unknown) => isBenchmarkError(error) && error.code === "snapshot_tree_dirty" && error.exitCode === 3,
    );
    removePath(join(repo, "sin-rastrear.txt"));
    assert.throws(
      () => assertCleanSnapshotCheckout({ git_commit: "0".repeat(40), git_tree: git.tree }, repo),
      (error: unknown) => isBenchmarkError(error) && error.code === "snapshot_commit_mismatch" && error.exitCode === 3,
    );
    assert.throws(
      () => assertCleanSnapshotCheckout({ git_commit: git.commit, git_tree: "0".repeat(40) }, repo),
      (error: unknown) => isBenchmarkError(error) && error.code === "snapshot_tree_mismatch" && error.exitCode === 3,
    );
  } finally {
    removePath(root);
  }
});
