import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
import {
  assertFinalizeUntouched,
  updateRubricEvidence,
  type ArchiveFixture,
} from "./benchmark-finalize-archive-helpers.ts";
import { writeRubricScores, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import { buildDshManifest, createSnapshotFixture, expectBenchmarkError } from "./benchmark-finalize-fixtures.test.ts";

function setupArchiveRun(root: string): ArchiveFixture {
  const runsDir = join(root, "runs");
  const runId = "finalize-archive-run";
  const runDir = join(runsDir, runId);
  ensureDir(runDir);
  const snapshot = createSnapshotFixture(runsDir, "snap-archive-test", { includeDshConfig: false });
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

function finalizeArchiveFixture(input: {
  readonly fixture: ArchiveFixture;
  readonly transcripts?: string;
  readonly results?: string;
}): ReturnType<typeof finalizeDsh> {
  return finalizeDsh({
    block: "agents",
    runId: input.fixture.runId,
    transcripts: input.transcripts ?? input.fixture.externalRoot,
    rubricScores: input.fixture.rubric.path,
    ...(input.results === undefined ? {} : { results: input.results }),
    runsDir: input.fixture.runsDir,
  });
}

function assertResultsFailure(input: {
  readonly fixture: ArchiveFixture;
  readonly resultsPath: string;
  readonly expectedCode: string;
  readonly manifestBefore: string;
  readonly rubricBefore: string;
}): void {
  const error = expectBenchmarkError(
    () => finalizeArchiveFixture({ fixture: input.fixture, results: input.resultsPath }),
    input.expectedCode,
    3,
  );
  if (input.expectedCode === "finalize_results_missing") {
    assert.ok(error.message.includes(input.resultsPath));
  }
  assertFinalizeUntouched({
    fixture: input.fixture,
    manifestBefore: input.manifestBefore,
    rubricBefore: input.rubricBefore,
  });
}

test(
  "finalize-dsh rewrites archived transcript evidence to .gz and updates rubric hash",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-archive-${randomSuffix()}`);
    try {
      const fixture = setupArchiveRun(root);
      writeOversizedEvents(join(fixture.externalRoot, "transcripts", "AGT-ES-01", "rep-1", "turn-1.events.jsonl"));
      const finalized = finalizeArchiveFixture({ fixture });
      assertArchivedRubricReferences({ fixture, finalized });
      assertArchivedRubricRevalidates(fixture);
      assert.equal(finalized.manifest.status, "completed");
    } finally {
      removePath(root);
    }
  },
);

test(
  "finalize-dsh normalizes ./ transcript evidence before rewriting compressed traces",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-archive-dot-${randomSuffix()}`);
    try {
      let fixture = setupArchiveRun(root);
      writeOversizedEvents(join(fixture.externalRoot, "transcripts", "AGT-ES-01", "rep-1", "turn-1.events.jsonl"));
      fixture = updateRubricEvidence({
        fixture,
        transform: (taskId, reference) =>
          taskId === "AGT-ES-01"
            ? reference.replace("AGT-ES-01/rep-1/turn-1.events.jsonl", "AGT-ES-01/rep-1/./turn-1.events.jsonl")
            : reference,
      });
      const finalized = finalizeArchiveFixture({ fixture });
      assertArchivedRubricReferences({ fixture, finalized });
      assertArchivedRubricRevalidates(fixture);
    } finally {
      removePath(root);
    }
  },
);

test(
  "finalize-dsh normalizes backslash artifact evidence for compressed in-place transcripts",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-archive-backslash-${randomSuffix()}`);
    try {
      let fixture = setupArchiveRun(root);
      const archiveRoot = join(fixture.runDir, "transcripts");
      writeTranscripts(archiveRoot, "agents", "all");
      writeOversizedEvents(join(archiveRoot, "AGT-ES-01", "rep-1", "turn-1.events.jsonl"));
      fixture = updateRubricEvidence({
        fixture,
        transform: (taskId, reference) =>
          taskId === "AGT-ES-01"
            ? reference.replace(
                "transcripts/AGT-ES-01/rep-1/turn-1.events.jsonl",
                "artifact:transcripts\\AGT-ES-01\\rep-1\\turn-1.events.jsonl",
              )
            : reference,
      });
      const finalized = finalizeArchiveFixture({ fixture, transcripts: archiveRoot });
      assert.equal(existsSync(join(archiveRoot, "AGT-ES-01", "rep-1", "turn-1.events.jsonl")), false);
      assert.equal(existsSync(join(archiveRoot, "AGT-ES-01", "rep-1", "turn-1.events.jsonl.gz")), true);
      const scores = readArchivedRubricScores(fixture.runDir);
      const largeTaskEntries = scores.filter((entry) => entry.task_id === "AGT-ES-01");
      assert.ok(largeTaskEntries.length > 0);
      for (const entry of largeTaskEntries) {
        assert.deepEqual(entry.evidence, ["artifact:transcripts/AGT-ES-01/rep-1/turn-1.events.jsonl.gz#event-1"]);
      }
      const finalHash = sha256File(join(fixture.runDir, "rubric_scores.json"));
      assert.equal(finalized.manifest.rubric_scores_sha256, finalHash);
      assert.equal(finalized.results["rubric_scores_sha256"], finalHash);
      assertArchivedRubricRevalidates(fixture);
      assert.equal(finalized.manifest.status, "completed");
    } finally {
      removePath(root);
    }
  },
);

test(
  "finalize-dsh validates results input before archiving or overwriting rubric scores",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-archive-results-${randomSuffix()}`);
    try {
      const fixture = setupArchiveRun(root);
      writeOversizedEvents(join(fixture.externalRoot, "transcripts", "AGT-ES-01", "rep-1", "turn-1.events.jsonl"));
      const manifestBefore = readFileSync(join(fixture.runDir, "manifest.json"), "utf8");
      const rubricBefore = readFileSync(join(fixture.runDir, "rubric_scores.json"), "utf8");
      assertResultsFailure({
        fixture,
        resultsPath: "missing-results.json",
        expectedCode: "finalize_results_missing",
        manifestBefore,
        rubricBefore,
      });
      const invalidResultsPath = join(root, "results-invalid.json");
      writeTextFile(invalidResultsPath, "{not-json\n");
      assertResultsFailure({
        fixture,
        resultsPath: invalidResultsPath,
        expectedCode: "finalize_results_invalid",
        manifestBefore,
        rubricBefore,
      });
      const correctedResultsPath = join(root, "results-corrected.json");
      writeJsonFile(correctedResultsPath, { custom_metric: 7, notes: ["retry"] });
      const finalized = finalizeArchiveFixture({ fixture, results: correctedResultsPath });
      assert.equal(finalized.results["custom_metric"], 7);
      assertArchivedRubricReferences({ fixture, finalized });
      assertArchivedRubricRevalidates(fixture);
      assert.equal(finalized.manifest.status, "completed");
    } finally {
      removePath(root);
    }
  },
);

test(
  "finalize-dsh does not publish manifest when archived rubric evidence fails revalidation",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-archive-revalidate-${randomSuffix()}`);
    try {
      let fixture = setupArchiveRun(root);
      writeTextFile(join(fixture.runDir, "transcripts", "EXTRA", "rep-1", "raw.txt"), "temporal\n");
      fixture = updateRubricEvidence({
        fixture,
        transform: (taskId, reference) => {
          if (taskId === "AGT-ES-01") {
            return reference.replace("AGT-ES-01/rep-1/turn-1.events.jsonl", "AGT-ES-01/rep-1/./turn-1.events.jsonl");
          }
          if (taskId === "AGT-EN-01") {
            return "artifact:transcripts/EXTRA/rep-1/raw.txt";
          }
          return reference;
        },
      });
      const manifestBefore = readFileSync(join(fixture.runDir, "manifest.json"), "utf8");
      const rubricBefore = readFileSync(join(fixture.runDir, "rubric_scores.json"), "utf8");
      expectBenchmarkError(() => finalizeArchiveFixture({ fixture }), "finalize_rubric_invalid", 3);
      assert.equal(readFileSync(join(fixture.runDir, "rubric_scores.json"), "utf8"), rubricBefore);
      assert.equal(readFileSync(join(fixture.runDir, "manifest.json"), "utf8"), manifestBefore);
      assert.equal(existsSync(join(fixture.runDir, "results.json")), false);
      assert.equal(
        readdirSync(fixture.runDir).some((name) => name.startsWith(".rubric_scores.")),
        false,
      );
      assert.equal(existsSync(join(fixture.runDir, "transcripts", "EXTRA", "rep-1", "raw.txt")), false);
    } finally {
      removePath(root);
    }
  },
);
