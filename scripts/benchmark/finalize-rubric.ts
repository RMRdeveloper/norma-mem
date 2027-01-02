import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { movePath, randomSuffix, sha256File, writeJsonFile } from "./files.ts";
import { rewriteRubricScoresEvidence } from "./rubric-evidence.ts";
import type { RubricScoresFile } from "./rubric-schema.ts";

export interface PreparedRubricArtifact {
  readonly destination: string;
  readonly stagedPath: string | null;
  readonly sha256: string;
  readonly evidenceRewrites: number;
}

export function stageRubricScores(input: {
  readonly runDir: string;
  readonly sourcePath: string;
  readonly scoresFile: RubricScoresFile;
  readonly archivedPaths: Readonly<Record<string, string>>;
}): PreparedRubricArtifact {
  const destination = join(input.runDir, "rubric_scores.json");
  const rewritten = rewriteRubricScoresEvidence({
    scoresFile: input.scoresFile,
    archivedPaths: input.archivedPaths,
  });
  if (rewritten.rewrittenCount === 0 && resolve(input.sourcePath) === resolve(destination)) {
    return { destination, stagedPath: null, sha256: sha256File(destination), evidenceRewrites: 0 };
  }
  const stagedPath = join(input.runDir, `.rubric_scores.${randomSuffix()}.tmp`);
  if (rewritten.rewrittenCount > 0) {
    writeJsonFile(stagedPath, rewritten.scoresFile);
  } else {
    writeFileSync(stagedPath, readFileSync(input.sourcePath));
  }
  return {
    destination,
    stagedPath,
    sha256: sha256File(stagedPath),
    evidenceRewrites: rewritten.rewrittenCount,
  };
}

export function persistPreparedRubric(artifact: PreparedRubricArtifact): void {
  if (artifact.stagedPath === null) {
    return;
  }
  movePath(artifact.stagedPath, artifact.destination);
}

export function cleanupStagedRubric(artifact: PreparedRubricArtifact | undefined): void {
  if (artifact === undefined || artifact.stagedPath === null || !existsSync(artifact.stagedPath)) {
    return;
  }
  unlinkSync(artifact.stagedPath);
}
