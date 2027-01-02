import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { ensureDir, randomSuffix, removePath, writeJsonFile } from "../scripts/benchmark/files.ts";
import { finalizeDsh } from "../scripts/benchmark/finalize.ts";
import { runManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";
import { expectedRubricEntries, writeRubricScores, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import {
  buildDshManifest,
  createSnapshotFixture,
  expectBenchmarkError,
  HASH_A,
  type PhysicalSnapshot,
} from "./benchmark-finalize-fixtures.test.ts";

function setupAgentsRun(root: string): {
  readonly runsDir: string;
  readonly runId: string;
  readonly runDir: string;
  readonly externalRoot: string;
  readonly snapshot: PhysicalSnapshot;
  readonly rubric: { readonly path: string; readonly hash: string };
  readonly manifest: Record<string, unknown>;
} {
  const runsDir = join(root, "runs");
  const runId = "finalize-agents-run";
  const runDir = join(runsDir, runId);
  ensureDir(runDir);
  const snapshot = createSnapshotFixture(runsDir, "snap-agents-test");
  const externalRoot = join(root, "external-evidence");
  writeTranscripts(join(externalRoot, "transcripts"), "agents", "all");
  const rubric = writeRubricScores({ runDir, runId, block: "agents", split: "all" });
  const manifest = buildDshManifest({
    runId,
    block: "agents",
    split: "all",
    snapshot,
    rubricHash: rubric.hash,
  });
  writeJsonFile(join(runDir, "manifest.json"), manifest);
  return { runsDir, runId, runDir, externalRoot, snapshot, rubric, manifest };
}

function assertFinalizedAgentsRun(
  finalized: ReturnType<typeof finalizeDsh>,
  input: ReturnType<typeof setupAgentsRun>,
): void {
  assert.equal(finalized.manifest.status, "completed");
  assert.equal(finalized.manifest.survey_sha256, undefined);
  assert.equal(finalized.rubricSummary.entries, expectedRubricEntries("agents", "all"));
  assert.equal((finalized.manifest.sanitization?.replacements_count ?? 0) > 0, true);
  assert.ok(finalized.manifest.sanitization?.rules.includes("email"));
  assert.ok(finalized.manifest.sanitization?.rules.includes("env_value:ACME_SECRET"));
  assert.equal(finalized.results["rubric_scores_file"], "rubric_scores.json");
  assert.ok(finalized.results["sanitization"] !== undefined);
  const archived = readFileSync(join(input.runDir, "transcripts", "AGT-ES-01", "rep-1", "turn-1.final.txt"), "utf8");
  assert.equal(archived.includes("valor-secreto"), false);
  assert.ok(archived.includes("<env:ACME_SECRET>"));
  assert.equal(archived.includes("ana@example.invalid"), false);
  assert.ok(archived.includes("<email>"));
  assert.equal(existsSync(join(input.runDir, "results.json")), true);
  assert.ok(readFileSync(join(input.runDir, "report.md"), "utf8").includes("PASS"));
  const finalManifest = JSON.parse(readFileSync(join(input.runDir, "manifest.json"), "utf8")) as unknown;
  const parsedFinal = runManifestSchema.safeParse(finalManifest);
  assert.equal(parsedFinal.success, true, JSON.stringify(parsedFinal.error?.issues));
  if (parsedFinal.success) {
    assert.equal(parsedFinal.data.git_commit, input.snapshot.git.commit);
    assert.equal(parsedFinal.data.git_tree, input.snapshot.git.tree);
    assert.equal(parsedFinal.data.snapshot_id, input.snapshot.snapshotId);
    assert.equal(parsedFinal.data.binary_sha256, input.snapshot.binarySha256);
  }
}

test(
  "finalize-dsh validates full matrix, snapshot traceability and external transcripts",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-runs-${randomSuffix()}`);
    try {
      const fixture = setupAgentsRun(root);
      const finalized = finalizeDsh({
        block: "agents",
        runId: fixture.runId,
        transcripts: fixture.externalRoot,
        rubricScores: fixture.rubric.path,
        runsDir: fixture.runsDir,
      });
      assertFinalizedAgentsRun(finalized, fixture);
    } finally {
      removePath(root);
    }
  },
);

test(
  "finalize-dsh rejects invented snapshot, commit, binary hash or size",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-trace-${randomSuffix()}`);
    try {
      const fixture = setupAgentsRun(root);
      const mutations: readonly { readonly label: string; readonly patch: Record<string, unknown> }[] = [
        { label: "snapshot_id", patch: { snapshot_id: "snap-missing" } },
        { label: "git_commit", patch: { git_commit: "0".repeat(40) } },
        { label: "git_tree", patch: { git_tree: "0".repeat(40) } },
        { label: "binary_sha256", patch: { binary_sha256: HASH_A } },
        { label: "binary_size_bytes", patch: { binary_size_bytes: fixture.snapshot.binarySizeBytes + 1 } },
      ];
      for (const mutation of mutations) {
        writeJsonFile(join(fixture.runDir, "manifest.json"), { ...fixture.manifest, ...mutation.patch });
        const error = expectBenchmarkError(
          () =>
            finalizeDsh({
              block: "agents",
              runId: fixture.runId,
              transcripts: fixture.externalRoot,
              rubricScores: fixture.rubric.path,
              runsDir: fixture.runsDir,
            }),
          "finalize_hash_mismatch",
          3,
        );
        assert.match(JSON.stringify(error.details), /snapshot|binary|git/iu, mutation.label);
        assert.equal(existsSync(join(fixture.runDir, "results.json")), false);
      }
    } finally {
      removePath(root);
    }
  },
);
