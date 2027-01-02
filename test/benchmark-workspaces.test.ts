import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";

import { BinaryVerifier, createDevBinary } from "../scripts/benchmark/binary.ts";
import {
  loadCorpusRules,
  loadFixtureDefinitions,
  loadIntegrityCases,
  loadLatencyRules,
  REPO_ROOT,
} from "../scripts/benchmark/data.ts";
import { isBenchmarkError } from "../scripts/benchmark/errors.ts";
import {
  ensureDir,
  randomSuffix,
  removePath,
  sha256File,
  writeJsonFile,
  writeTextFile,
} from "../scripts/benchmark/files.ts";
import type { FixtureCatalogs } from "../scripts/benchmark/fixture-actions.ts";
import { materializeFixture } from "../scripts/benchmark/fixtures.ts";
import { executeCase } from "../scripts/benchmark/integrity.ts";
import { resolveExecution } from "../scripts/benchmark/run-deterministic-support.ts";
import { runDeterministic } from "../scripts/benchmark/run-deterministic.ts";
import {
  probeSnapshotArtifact,
  snapshotInit,
  verifySnapshot,
  verifyWorkingTree,
} from "../scripts/benchmark/snapshots.ts";
import {
  assertDevRunsDir,
  assertWorkspaceGuard,
  defaultTmpEvalRoot,
  realpathLoose,
} from "../scripts/benchmark/workspace-guard.ts";

async function expectBenchmarkError(promise: Promise<unknown>, code: string, exitCode: number): Promise<void> {
  try {
    await promise;
    assert.fail(`expected ${code}`);
  } catch (error) {
    assert.equal(isBenchmarkError(error), true);
    if (isBenchmarkError(error)) {
      assert.equal(error.code, code);
      assert.equal(error.exitCode, exitCode);
    }
  }
}

test("workspace guard rejects repo cwd and unexpected ancestor workspaces, accepts multi-repo mother root", () => {
  const root = join(defaultTmpEvalRoot(), `test-guard-${randomSuffix()}`);
  const container = join(root, "ancestor", "project");
  const child = join(container, "repo-child");
  const mother = join(root, "mother");
  const api = join(mother, "api");
  try {
    ensureDir(join(container, "norma"));
    ensureDir(child);
    writeTextFile(join(container, "norma", "config.json"), "{}");
    ensureDir(join(mother, "norma"));
    ensureDir(api);
    writeTextFile(join(mother, "norma", "config.json"), "{}");
    assert.throws(
      () => assertWorkspaceGuard({ workspaceRoot: REPO_ROOT, cwd: REPO_ROOT, expectedRoot: REPO_ROOT, hasNorma: true }),
      (error: unknown) => isBenchmarkError(error) && error.exitCode === 3 && error.code === "workspace_guard_failure",
    );
    assert.throws(
      () => assertWorkspaceGuard({ workspaceRoot: child, cwd: child, hasNorma: false }),
      (error: unknown) =>
        isBenchmarkError(error) &&
        error.code === "workspace_guard_failure" &&
        String(error.message).includes("ancestor"),
    );
    const accepted = assertWorkspaceGuard({ workspaceRoot: mother, cwd: api, expectedRoot: mother, hasNorma: true });
    assert.equal(accepted.expected_root, realpathLoose(mother));
    assert.equal(accepted.cwd, realpathLoose(api));
    assert.throws(
      () =>
        assertWorkspaceGuard({
          workspaceRoot: join(REPO_ROOT, "benchmarks", "runs"),
          cwd: join(REPO_ROOT, "benchmarks", "runs"),
          expectedRoot: join(REPO_ROOT, "benchmarks", "runs"),
          hasNorma: true,
        }),
      (error: unknown) => isBenchmarkError(error) && error.code === "workspace_guard_failure",
    );
  } finally {
    removePath(root);
  }
});

test("--dev runtime guards require external runs-dir, use dev bundle and reject golden-only with dev", async () => {
  const tempRuns = join(defaultTmpEvalRoot(), `test-runs-${randomSuffix()}`);
  assert.throws(
    () => assertDevRunsDir(),
    (error: unknown) => isBenchmarkError(error) && error.code === "dev_runs_dir_missing",
  );
  assert.throws(
    () => assertDevRunsDir(join(REPO_ROOT, "benchmarks", "runs")),
    (error: unknown) => isBenchmarkError(error) && error.code === "dev_runs_dir_inside_repo",
  );
  assert.throws(
    () => assertDevRunsDir(defaultTmpEvalRoot()),
    (error: unknown) => isBenchmarkError(error) && error.code === "dev_runs_dir_invalid",
  );
  assert.equal(assertDevRunsDir(tempRuns), realpathLoose(tempRuns));
  const binary = createDevBinary();
  assert.equal(binary.source, "dev");
  assert.equal(binary.name, "norma.cjs");
  assert.equal(binary.version, "norma 0.1.1");
  assert.match(binary.sha256, /^[0-9a-f]{64}$/u);
  assert.equal(binary.execPath, process.execPath);
  assert.deepEqual(binary.prefixArgs, [resolve(REPO_ROOT, "dist", "norma.cjs")]);
  const execution = resolveExecution({ block: "integrity", dev: true, goldenOnly: false, runsDir: tempRuns });
  assert.equal(execution.mode, "dev");
  assert.equal(execution.binarySource, "dev");
  assert.equal(execution.snapshotId, null);
  assert.equal(execution.binaryVersion, "norma 0.1.1");
  await expectBenchmarkError(
    runDeterministic({ block: "proposal-language", dev: true, goldenOnly: true, runsDir: tempRuns }),
    "usage",
    2,
  );
  await expectBenchmarkError(
    runDeterministic({ block: "proposal-language", dev: true, goldenOnly: false, runsDir: tempRuns }),
    "usage",
    2,
  );
  await expectBenchmarkError(
    runDeterministic({ block: "search", dev: true, goldenOnly: false, runsDir: join(REPO_ROOT, "benchmarks", "runs") }),
    "dev_runs_dir_inside_repo",
    3,
  );
});

test("deterministic runs refuse to overwrite an existing run-id directory", async () => {
  const runsDir = join(defaultTmpEvalRoot(), `test-existing-run-${randomSuffix()}`);
  const runId = "existing-run-id";
  const runDir = join(runsDir, runId);
  try {
    ensureDir(runDir);
    writeTextFile(join(runDir, "sentinel.txt"), "keep-me");
    await expectBenchmarkError(
      runDeterministic({ block: "integrity", dev: true, goldenOnly: false, runsDir, runId }),
      "run_id_exists",
      3,
    );
    assert.equal(readFileSync(join(runDir, "sentinel.txt"), "utf8"), "keep-me");
    assert.equal(existsSync(join(runDir, "manifest.json")), false);
  } finally {
    removePath(runsDir);
  }
});

test("snapshot validation rejects dirty/commit mismatch, bad commit format and dataset hash mismatch", () => {
  assert.throws(
    () => snapshotInit({ commit: "not-a-sha", linuxBinary: join(REPO_ROOT, "dist", "norma.cjs") }),
    (error: unknown) => isBenchmarkError(error) && error.code === "snapshot_invalid_commit" && error.exitCode === 3,
  );
  try {
    verifyWorkingTree("0".repeat(40), REPO_ROOT);
    assert.fail("expected dirty tree or commit mismatch");
  } catch (error) {
    assert.equal(isBenchmarkError(error), true);
    if (isBenchmarkError(error)) {
      assert.equal(error.exitCode, 3);
      assert.ok(error.code === "snapshot_tree_dirty" || error.code === "snapshot_commit_mismatch");
    }
  }
  const snapshotDir = join(defaultTmpEvalRoot(), `test-snapshot-${randomSuffix()}`);
  try {
    mkdirSync(join(snapshotDir, "bin"), { recursive: true });
    const hash64 = "b".repeat(64);
    const master = {
      schema_version: 1,
      snapshot_id: "snap-test",
      created_at: "2027-01-01T00:00:00.000Z",
      eval_version: "v0.2",
      package_version: "0.1.1",
      git_commit: "a".repeat(40),
      git_tree: "c".repeat(40),
      git_dirty: false,
      dataset_sha256: { "benchmarks/README.md": hash64 },
      harness_sha256: { "scripts/benchmark.mjs": hash64 },
      binaries: [{ platform: "linux-x64", name: "norma", source: "bin/norma", sha256: hash64, size_bytes: 1 }],
      environment: { harness_node: "24.18.0", os: "Linux", kernel: "test", arch: "x64" },
      overlays: [],
      dsh: { version: "0.4.0-rc.2", profile: "headless", host: null, models: null, open_decisions: [] },
      open_decisions: [],
    };
    writeJsonFile(join(snapshotDir, "master-manifest.json"), master);
    assert.throws(
      () => verifySnapshot(snapshotDir),
      (error: unknown) => isBenchmarkError(error) && error.code === "snapshot_dataset_mismatch",
    );
  } finally {
    removePath(snapshotDir);
  }
});

test("cross-platform snapshot artifact records hash without executing a foreign binary", () => {
  const crossFile = join(defaultTmpEvalRoot(), `test-cross-${randomSuffix()}.bin`);
  try {
    writeTextFile(crossFile, "cross-platform-binary-bytes");
    const foreignPlatform = process.platform === "win32" ? "linux-x64" : "win-x64";
    const artifact = probeSnapshotArtifact(crossFile, foreignPlatform);
    assert.equal(artifact.version, "not-executed-cross-platform");
    assert.equal(artifact.sha256, sha256File(crossFile));
    assert.equal(artifact.sizeBytes, Buffer.byteLength("cross-platform-binary-bytes"));
  } finally {
    removePath(crossFile);
  }
});

test("integrity INT-01 runs end to end on dist/norma.cjs in a temporary workspace outside the repo", async () => {
  const suffix = randomSuffix();
  const binary = createDevBinary();
  const verifier = new BinaryVerifier();
  const corpus = loadCorpusRules();
  const latency = loadLatencyRules();
  const catalogs: FixtureCatalogs = {
    corpusById: new Map(corpus.map((rule) => [rule.id, rule])),
    latencyById: new Map(latency.map((rule) => [rule.id, rule])),
  };
  const definition = loadFixtureDefinitions().find((fixture) => fixture.id === "int-single-approved");
  const caseDef = loadIntegrityCases().find((item) => item.id === "INT-01");
  assert.ok(definition !== undefined && caseDef !== undefined);
  assert.equal(sha256File(join(REPO_ROOT, "dist", "norma.cjs")), binary.sha256);
  const runRoot = join(defaultTmpEvalRoot(), `test-integrity-${suffix}`);
  mkdirSync(runRoot, { recursive: true });
  const template = await materializeFixture({
    fixture: definition,
    catalogs,
    binary,
    verifier,
    runId: `test-integrity-${suffix}`,
    purpose: "template",
  });
  try {
    const result = await executeCase({ template, caseDef, catalogs, binary, verifier, runRoot });
    assert.equal(result.pass, true, JSON.stringify(result.assertions.filter((assertion) => !assertion.pass)));
    assert.equal(result.actual_errors[0]?.code, "regla_alterada");
    assert.equal(result.workspace_unchanged, true);
    assert.equal(result.leftovers.lock, false);
  } finally {
    removePath(template.workspace_root);
    removePath(runRoot);
  }
});
