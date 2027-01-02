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
import { surveyRelativePath, validateFluencySurveys } from "../scripts/benchmark/fluency-survey.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";
import { writeRubricScores, writeSurveys, writeTranscripts } from "./benchmark-finalize-evidence.test.ts";
import {
  buildDshManifest,
  createSnapshotFixture,
  expectBenchmarkError,
  HASH_A,
  type PhysicalSnapshot,
} from "./benchmark-finalize-fixtures.test.ts";

interface FluencyFixture {
  readonly runsDir: string;
  readonly runId: string;
  readonly runDir: string;
  readonly externalRoot: string;
  readonly snapshot: PhysicalSnapshot;
  readonly rubric: { readonly path: string; readonly hash: string };
  readonly manifest: Record<string, unknown>;
  readonly options: Parameters<typeof finalizeDsh>[0];
}

function setupFluencyRun(root: string): FluencyFixture {
  const runsDir = join(root, "runs");
  const runId = "finalize-fluency-run";
  const runDir = join(runsDir, runId);
  ensureDir(runDir);
  const snapshot = createSnapshotFixture(runsDir, "snap-fluency-test", { includeDshConfig: false });
  const externalRoot = join(root, "external-evidence");
  writeTranscripts(join(externalRoot, "transcripts"), "fluency", "all");
  writeSurveys(runDir);
  const rubric = writeRubricScores({ runDir, runId, block: "fluency", split: "all" });
  const manifest = buildDshManifest({ runId, block: "fluency", split: "all", snapshot, rubricHash: rubric.hash });
  writeJsonFile(join(runDir, "manifest.json"), manifest);
  const options = {
    block: "fluency" as const,
    runId,
    transcripts: externalRoot,
    rubricScores: rubric.path,
    runsDir,
  };
  return { runsDir, runId, runDir, externalRoot, snapshot, rubric, manifest, options };
}

function expectSurveyFailure(fixture: FluencyFixture, pattern: RegExp): void {
  const error = expectBenchmarkError(() => finalizeDsh(fixture.options), "finalize_fluency_survey_invalid", 3);
  assert.match(JSON.stringify(error.details), pattern);
  assert.equal(existsSync(join(fixture.runDir, "results.json")), false);
}

function checkMissingSurvey(fixture: FluencyFixture): void {
  const surveyPath = join(fixture.runDir, surveyRelativePath("multi-repo"));
  const saved = readFileSync(surveyPath, "utf8");
  removePath(surveyPath);
  expectSurveyFailure(fixture, /missing survey for variant multi-repo/u);
  writeTextFile(surveyPath, saved);
}

function checkInvalidSurveys(fixture: FluencyFixture): void {
  writeSurveys(fixture.runDir, (variant, payload) => {
    if (variant === "es") {
      payload["simulated_user"] = false;
    }
  });
  expectSurveyFailure(fixture, /simulated_user/u);
  writeSurveys(fixture.runDir, (variant, payload) => {
    if (variant === "en-US") {
      payload["clarity"] = 6;
    }
  });
  expectSurveyFailure(fixture, /Too big|<=5/u);
  writeSurveys(fixture.runDir, (variant, payload) => {
    if (variant === "multi-repo") {
      payload["comfort"] = 3;
    }
  });
  expectSurveyFailure(fixture, /comfort gate failed/u);
  writeSurveys(fixture.runDir);
}

function checkSurveyReferenceAndHash(fixture: FluencyFixture): Parameters<typeof finalizeDsh>[0] {
  const withoutRefs = writeRubricScores({
    runDir: fixture.runDir,
    runId: fixture.runId,
    block: "fluency",
    split: "all",
    includeSurveyReferences: false,
  });
  writeJsonFile(join(fixture.runDir, "manifest.json"), {
    ...fixture.manifest,
    rubric_scores_sha256: withoutRefs.hash,
  });
  const referenceError = expectBenchmarkError(
    () => finalizeDsh({ ...fixture.options, rubricScores: withoutRefs.path }),
    "finalize_fluency_survey_invalid",
    3,
  );
  assert.match(
    JSON.stringify(referenceError.details),
    /rubric_scores must reference artifact:surveys\/es\/survey\.json/u,
  );
  const restored = writeRubricScores({ runDir: fixture.runDir, runId: fixture.runId, block: "fluency", split: "all" });
  writeJsonFile(join(fixture.runDir, "manifest.json"), {
    ...fixture.manifest,
    rubric_scores_sha256: restored.hash,
    survey_sha256: { es: HASH_A, "en-US": HASH_A, "multi-repo": HASH_A },
  });
  expectSurveyFailure(fixture, /survey_sha256 does not match/u);
  writeJsonFile(join(fixture.runDir, "manifest.json"), {
    ...fixture.manifest,
    rubric_scores_sha256: restored.hash,
  });
  return { ...fixture.options, rubricScores: restored.path };
}

test(
  "fluency finalize rejects missing, invalid or unreferenced surveys and hash mismatches",
  { skip: process.platform === "win32" },
  () => {
    const root = join(defaultTmpEvalRoot(), `test-finalize-fluency-${randomSuffix()}`);
    try {
      const fixture = setupFluencyRun(root);
      checkMissingSurvey(fixture);
      checkInvalidSurveys(fixture);
      const finalOptions = checkSurveyReferenceAndHash(fixture);
      const finalized = finalizeDsh(finalOptions);
      const surveyHashes = validateFluencySurveys(fixture.runDir);
      assert.equal(finalized.manifest.status, "completed");
      assert.equal(surveyHashes.ok, true);
      assert.deepEqual(finalized.manifest.survey_sha256, surveyHashes.hashes);
      assert.deepEqual(finalized.results["survey_sha256"], surveyHashes.hashes);
      assert.equal((finalized.results["survey_gate"] as Record<string, unknown>)["pass"], true);
      assert.equal((finalized.results["surveys"] as readonly unknown[]).length, 3);
      for (const variant of ["es", "en-US", "multi-repo"]) {
        assert.equal(
          finalized.manifest.survey_sha256?.[variant],
          sha256File(join(fixture.runDir, surveyRelativePath(variant))),
        );
      }
    } finally {
      removePath(root);
    }
  },
);
