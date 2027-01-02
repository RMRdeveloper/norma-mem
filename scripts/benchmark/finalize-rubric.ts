import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { movePath, randomSuffix, sha256File, writeJsonFile } from "./files.ts";
import { rewriteRubricScoresEvidence } from "./rubric-evidence.ts";
import type { RubricScoresFile } from "./rubric-schema.ts";

interface RubricArtifactBase {
  readonly destination: string;
  readonly sha256: string;
  readonly evidenceRewrites: number;
}

export type PreparedRubricArtifact =
  | (RubricArtifactBase & { readonly state: "destination" })
  | (RubricArtifactBase & { readonly state: "staged"; readonly stagedPath: string });

function writeStagedRubricFile(input: {
  readonly runDir: string;
  readonly sourcePath: string;
  readonly rewritten: ReturnType<typeof rewriteRubricScoresEvidence>;
}): string {
  const stagedPath = join(input.runDir, `.rubric_scores.${randomSuffix()}.tmp`);
  try {
    if (input.rewritten.rewrittenCount > 0) {
      writeJsonFile(stagedPath, input.rewritten.scoresFile);
    } else {
      writeFileSync(stagedPath, readFileSync(input.sourcePath));
    }
    return stagedPath;
  } catch (error) {
    if (existsSync(stagedPath)) {
      unlinkSync(stagedPath);
    }
    throw error;
  }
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
    return { state: "destination", destination, sha256: sha256File(destination), evidenceRewrites: 0 };
  }
  const stagedPath = writeStagedRubricFile({ runDir: input.runDir, sourcePath: input.sourcePath, rewritten });
  return {
    state: "staged",
    destination,
    stagedPath,
    sha256: sha256File(stagedPath),
    evidenceRewrites: rewritten.rewrittenCount,
  };
}

export function rubricArtifactPath(artifact: PreparedRubricArtifact): string {
  return artifact.state === "staged" ? artifact.stagedPath : artifact.destination;
}

export function persistPreparedRubric(artifact: PreparedRubricArtifact): void {
  if (artifact.state !== "staged") {
    return;
  }
  movePath(artifact.stagedPath, artifact.destination);
}

export function cleanupStagedRubric(artifact: PreparedRubricArtifact): void {
  if (artifact.state !== "staged" || !existsSync(artifact.stagedPath)) {
    return;
  }
  unlinkSync(artifact.stagedPath);
}
