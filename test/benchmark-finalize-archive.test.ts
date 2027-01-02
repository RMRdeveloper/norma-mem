import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import {
  ensureDir,
  randomSuffix,
  removePath,
  sha256File,
  writeJsonFile,
  writeTextFile,
} from "../scripts/benchmark/files.ts";
import { finalizeDsh } from "../scripts/benchmark/finalize.ts";
import { validateRubricScoresFile } from "../scripts/benchmark/rubric-validation.ts";
import { catalogTasksFor, repetitionsForBlock } from "../scripts/benchmark/task-matrix.ts";
import { TRANSCRIPT_GZIP_THRESHOLD_BYTES } from "../scripts/benchmark/transcripts.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";
import { writeRubricScores, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import { buildDshManifest, createSnapshotFixture } from "./benchmark-finalize-fixtures.test.ts";

interface ArchiveFixture {
  readonly runsDir: string;
  readonly runId: string;
  readonly runDir: string;
  readonly externalRoot: string;
  readonly rubric: { readonly path: string; readonly hash: string };
}

function setupArchiveRun(root: string): ArchiveFixture {
  const runsDir = join(root, "runs");
  const runId = "finalize-archive-run";
  const runDir = join(runsDir, runId);
  ensureDir(runDir);
  const snapshot = createSnapshotFixture(runsDir, "snap-archive-test");
  const externalRoot = join(root, "external-evidence");
  writeTranscripts(join(externalRoot, "transcripts"), "agents", "all");
  const rubric = writeRubricScores({ runDir, runId, block: "agents", split: "all" });
  const manifest = buildDshManifest({ runId, block: "agents", split: "all", snapshot, rubricHash: rubric.hash });
  writeJsonFile(join(runDir, "manifest.json"), manifest);
  return { runsDir, runId, runDir, externalRoot, rubric };
}

interface RubricEntryView {
  readonly task_id: string;
  readonly evidence: readonly string[];
}

function writeOversizedEvents(eventsPath: string): void {
  const padding = " ".repeat(TRANSCRIPT_GZIP_THRESHOLD_BYTES + 1024);
  writeTextFile(
    eventsPath,
    [
      JSON.stringify({ type: "tool_call", id: "c1", name: "norma_check", ok: true }),
      JSON.stringify({ type: "tool_result", call_id: "c1", isError: false, ok: true }),
      JSON.stringify({ type: "final", text: padding }),
      "",
    ].join("\n"),
  );
}

function readArchivedRubricScores(runDir: string): readonly RubricEntryView[] {
  const parsed = JSON.parse(readFileSync(join(runDir, "rubric_scores.json"), "utf8")) as {
    readonly scores: readonly RubricEntryView[];
  };
  return parsed.scores;
}

function assertArchivedRubricReferences(input: {
  readonly fixture: ArchiveFixture;
  readonly finalized: ReturnType<typeof finalizeDsh>;
}): void {
  const { fixture, finalized } = input;
  const archivedDirectory = join(fixture.runDir, "transcripts", "AGT-ES-01", "rep-1");
  assert.equal(existsSync(join(archivedDirectory, "turn-1.events.jsonl.gz")), true);
  assert.equal(existsSync(join(archivedDirectory, "turn-1.events.jsonl")), false);
  const scores = readArchivedRubricScores(fixture.runDir);
  const largeTaskEntries = scores.filter((entry) => entry.task_id === "AGT-ES-01");
  assert.ok(largeTaskEntries.length > 0);
  for (const entry of largeTaskEntries) {
    assert.deepEqual(entry.evidence, ["transcripts/AGT-ES-01/rep-1/turn-1.events.jsonl.gz#event-1"]);
  }
  const smallTaskEntry = scores.find((entry) => entry.task_id === "AGT-EN-01");
  assert.ok(smallTaskEntry !== undefined);
  assert.deepEqual(smallTaskEntry.evidence, ["transcripts/AGT-EN-01/rep-1/turn-1.events.jsonl#event-1"]);
  const finalHash = sha256File(join(fixture.runDir, "rubric_scores.json"));
  assert.notEqual(finalHash, fixture.rubric.hash);
  assert.equal(finalized.manifest.rubric_scores_sha256, finalHash);
  assert.equal(finalized.results["rubric_scores_sha256"], finalHash);
  assert.equal(finalized.results["rubric_evidence_rewrites"], largeTaskEntries.length);
  const compressed = finalized.manifest.sanitization?.compressed ?? [];
  assert.equal(compressed.length, 1);
  assert.equal(compressed[0]?.original_path, "AGT-ES-01/rep-1/turn-1.events.jsonl");
  assert.equal(compressed[0]?.archived_path, "AGT-ES-01/rep-1/turn-1.events.jsonl.gz");
}

function assertArchivedRubricRevalidates(fixture: ArchiveFixture): void {
  const revalidated = validateRubricScoresFile({
    filePath: join(fixture.runDir, "rubric_scores.json"),
    runDir: fixture.runDir,
    runId: fixture.runId,
    block: "agents",
    tasks: catalogTasksFor("agents", "all").map((task) => task.context),
    repetitions: repetitionsForBlock("agents"),
    transcriptRoot: join(fixture.runDir, "transcripts"),
  });
  assert.equal(revalidated.ok, true, JSON.stringify(revalidated.errors));
}

test(
  "finalize-dsh rewrites archived transcript evidence to .gz and updates rubric hash",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-archive-${randomSuffix()}`);
    try {
      const fixture = setupArchiveRun(root);
      writeOversizedEvents(join(fixture.externalRoot, "transcripts", "AGT-ES-01", "rep-1", "turn-1.events.jsonl"));
      const finalized = finalizeDsh({
        block: "agents",
        runId: fixture.runId,
        transcripts: fixture.externalRoot,
        rubricScores: fixture.rubric.path,
        runsDir: fixture.runsDir,
      });
      assertArchivedRubricReferences({ fixture, finalized });
      assertArchivedRubricRevalidates(fixture);
      assert.equal(finalized.manifest.status, "completed");
    } finally {
      removePath(root);
    }
  },
);
