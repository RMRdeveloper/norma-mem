import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { sha256File, writeJsonFile } from "../scripts/benchmark/files.ts";
import type { RubricScoresFile } from "../scripts/benchmark/rubric-schema.ts";

export interface ArchiveFixture {
  readonly runsDir: string;
  readonly runId: string;
  readonly runDir: string;
  readonly externalRoot: string;
  readonly rubric: { readonly path: string; readonly hash: string };
}

function rewriteRubricEvidenceFile(input: {
  readonly fixture: ArchiveFixture;
  readonly transform: (taskId: string, reference: string) => string;
}): { readonly rubricPath: string; readonly hash: string } {
  const rubricPath = join(input.fixture.runDir, "rubric_scores.json");
  const parsed = JSON.parse(readFileSync(rubricPath, "utf8")) as RubricScoresFile;
  const updated: RubricScoresFile = {
    ...parsed,
    scores: parsed.scores.map((entry) =>
      Object.assign({}, entry, {
        evidence: entry.evidence.map((reference) => input.transform(entry.task_id, reference)),
      }),
    ),
  };
  writeJsonFile(rubricPath, updated);
  return { rubricPath, hash: sha256File(rubricPath) };
}

function syncManifestRubricHash(input: { readonly runDir: string; readonly hash: string }): void {
  const manifestPath = join(input.runDir, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
  writeJsonFile(manifestPath, { ...manifest, rubric_scores_sha256: input.hash });
}

export function updateRubricEvidence(input: {
  readonly fixture: ArchiveFixture;
  readonly transform: (taskId: string, reference: string) => string;
}): ArchiveFixture {
  const rewritten = rewriteRubricEvidenceFile({ fixture: input.fixture, transform: input.transform });
  syncManifestRubricHash({ runDir: input.fixture.runDir, hash: rewritten.hash });
  return { ...input.fixture, rubric: { path: rewritten.rubricPath, hash: rewritten.hash } };
}

export function assertFinalizeUntouched(input: {
  readonly fixture: ArchiveFixture;
  readonly manifestBefore: string;
  readonly rubricBefore: string;
}): void {
  const rubricPath = join(input.fixture.runDir, "rubric_scores.json");
  assert.equal(readFileSync(rubricPath, "utf8"), input.rubricBefore);
  assert.equal(sha256File(rubricPath), input.fixture.rubric.hash);
  assert.equal(readFileSync(join(input.fixture.runDir, "manifest.json"), "utf8"), input.manifestBefore);
  assert.equal(existsSync(join(input.fixture.runDir, "transcripts")), false);
  assert.equal(existsSync(join(input.fixture.runDir, "results.json")), false);
}
