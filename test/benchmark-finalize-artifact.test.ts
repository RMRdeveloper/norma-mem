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
import { updateRubricEvidence, type ArchiveFixture } from "./benchmark-finalize-archive-helpers.ts";
import { writeRubricScores, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import { buildDshManifest, createSnapshotFixture } from "./benchmark-finalize-fixtures.test.ts";

interface RubricEntryView {
  readonly task_id: string;
  readonly evidence: readonly string[];
}

function setupInPlaceArchiveRun(root: string): ArchiveFixture {
  const runsDir = join(root, "runs");
  const runId = "finalize-artifact-run";
  const runDir = join(runsDir, runId);
  ensureDir(runDir);
  const snapshot = createSnapshotFixture(runsDir, "snap-artifact-test", { includeDshConfig: false });
  const archiveRoot = join(runDir, "transcripts");
  writeTranscripts(archiveRoot, "agents", "all");
  const rubric = writeRubricScores({ runDir, runId, block: "agents", split: "all" });
  const manifest = buildDshManifest({ runId, block: "agents", split: "all", snapshot, rubricHash: rubric.hash });
  writeJsonFile(join(runDir, "manifest.json"), manifest);
  return { runsDir, runId, runDir, externalRoot: archiveRoot, rubric };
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

function finalizeArchiveFixture(input: {
  readonly fixture: ArchiveFixture;
  readonly transcripts: string;
}): ReturnType<typeof finalizeDsh> {
  return finalizeDsh({
    block: "agents",
    runId: input.fixture.runId,
    transcripts: input.transcripts,
    rubricScores: input.fixture.rubric.path,
    runsDir: input.fixture.runsDir,
  });
}

function assertFinalizeInPlaceArtifactEvidence(input: { readonly artifactReference: string }): void {
  const root = join(defaultTmpEvalRoot(), `test-finalize-artifact-${randomSuffix()}`);
  try {
    const archiveRoot = join(root, "runs", "finalize-artifact-run", "transcripts");
    let fixture = setupInPlaceArchiveRun(root);
    writeOversizedEvents(join(archiveRoot, "AGT-ES-01", "rep-1", "turn-1.events.jsonl"));
    fixture = updateRubricEvidence({
      fixture,
      transform: (taskId, reference) =>
        taskId === "AGT-ES-01"
          ? reference.replace("transcripts/AGT-ES-01/rep-1/turn-1.events.jsonl", input.artifactReference)
          : reference,
    });
    const finalized = finalizeArchiveFixture({ fixture, transcripts: archiveRoot });
    assert.equal(existsSync(join(archiveRoot, "AGT-ES-01", "rep-1", "turn-1.events.jsonl")), false);
    assert.equal(existsSync(join(archiveRoot, "AGT-ES-01", "rep-1", "turn-1.events.jsonl.gz")), true);
    const largeTaskEntries = readArchivedRubricScores(fixture.runDir).filter((entry) => entry.task_id === "AGT-ES-01");
    assert.ok(largeTaskEntries.length > 0);
    for (const entry of largeTaskEntries) {
      assert.deepEqual(entry.evidence, ["artifact:transcripts/AGT-ES-01/rep-1/turn-1.events.jsonl.gz#event-1"]);
    }
    const finalHash = sha256File(join(fixture.runDir, "rubric_scores.json"));
    assert.notEqual(finalHash, fixture.rubric.hash);
    assert.equal(finalized.manifest.rubric_scores_sha256, finalHash);
    assert.equal(finalized.results["rubric_scores_sha256"], finalHash);
    assert.equal(finalized.results["rubric_evidence_rewrites"], largeTaskEntries.length);
    assertArchivedRubricRevalidates(fixture);
    assert.equal(finalized.manifest.status, "completed");
  } finally {
    removePath(root);
  }
}

test(
  "finalize-dsh normalizes non-canonical artifact evidence for compressed in-place transcripts",
  { skip: process.platform === "win32" },
  () => {
    for (const artifactReference of [
      "artifact:transcripts\\AGT-ES-01\\rep-1\\turn-1.events.jsonl",
      "artifact:./transcripts/AGT-ES-01/rep-1/turn-1.events.jsonl",
      "artifact:x/../transcripts/AGT-ES-01/rep-1/turn-1.events.jsonl",
    ]) {
      assertFinalizeInPlaceArtifactEvidence({ artifactReference });
    }
  },
);
