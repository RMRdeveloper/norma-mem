import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import type { RubricScoresFile } from "./rubric-schema.ts";

const TRANSCRIPTS_PREFIX = "transcripts/";
const FRAGMENT_SEPARATOR = "#";
const ARTIFACT_PREFIX = "artifact:";
const ARTIFACT_TRANSCRIPTS_PREFIX = `${ARTIFACT_PREFIX}${TRANSCRIPTS_PREFIX}`;

export function resolveEvidence(runDir: string, reference: string, transcriptRoot: string): string | null {
  const cleanReference = reference.split(FRAGMENT_SEPARATOR)[0] ?? reference;
  let target: string;
  let allowedRoot: string;
  if (cleanReference.startsWith(ARTIFACT_PREFIX)) {
    target = join(runDir, cleanReference.slice(ARTIFACT_PREFIX.length));
    allowedRoot = resolve(runDir);
  } else if (cleanReference.startsWith(TRANSCRIPTS_PREFIX)) {
    target = join(transcriptRoot, cleanReference.slice(TRANSCRIPTS_PREFIX.length));
    allowedRoot = resolve(transcriptRoot);
  } else {
    return null;
  }
  const resolved = resolve(target);
  const rel = relative(allowedRoot, resolved);
  if (rel.startsWith("..") || resolve(allowedRoot, rel) !== resolved) {
    return null;
  }
  return existsSync(resolved) ? resolved : null;
}

function transcriptPrefixFor(cleanReference: string): string | null {
  if (cleanReference.startsWith(TRANSCRIPTS_PREFIX)) {
    return TRANSCRIPTS_PREFIX;
  }
  if (cleanReference.startsWith(ARTIFACT_TRANSCRIPTS_PREFIX)) {
    return ARTIFACT_TRANSCRIPTS_PREFIX;
  }
  return null;
}

export function rewriteEvidenceReference(reference: string, archivedPaths: Readonly<Record<string, string>>): string {
  const separatorIndex = reference.indexOf(FRAGMENT_SEPARATOR);
  const cleanReference = separatorIndex === -1 ? reference : reference.slice(0, separatorIndex);
  const fragment = separatorIndex === -1 ? "" : reference.slice(separatorIndex);
  const prefix = transcriptPrefixFor(cleanReference);
  if (prefix === null) {
    return reference;
  }
  const relativePath = cleanReference.slice(prefix.length);
  const archivedPath = archivedPaths[relativePath];
  if (archivedPath === undefined || archivedPath === relativePath) {
    return reference;
  }
  return `${prefix}${archivedPath}${fragment}`;
}

interface RewrittenRubricEntry {
  readonly entry: RubricScoresFile["scores"][number];
  readonly rewrittenCount: number;
}

function rewriteEntryEvidence(
  entry: RubricScoresFile["scores"][number],
  archivedPaths: Readonly<Record<string, string>>,
): RewrittenRubricEntry {
  let rewrittenCount = 0;
  const evidence = entry.evidence.map((reference) => {
    const rewritten = rewriteEvidenceReference(reference, archivedPaths);
    if (rewritten !== reference) {
      rewrittenCount += 1;
    }
    return rewritten;
  });
  if (rewrittenCount === 0) {
    return { entry, rewrittenCount: 0 };
  }
  return { entry: { ...entry, evidence }, rewrittenCount };
}

export function rewriteRubricScoresEvidence(input: {
  readonly scoresFile: RubricScoresFile;
  readonly archivedPaths: Readonly<Record<string, string>>;
}): { readonly scoresFile: RubricScoresFile; readonly rewrittenCount: number } {
  let rewrittenCount = 0;
  const scores = input.scoresFile.scores.map((entry) => {
    const rewritten = rewriteEntryEvidence(entry, input.archivedPaths);
    rewrittenCount += rewritten.rewrittenCount;
    return rewritten.entry;
  });
  if (rewrittenCount === 0) {
    return { scoresFile: input.scoresFile, rewrittenCount: 0 };
  }
  return { scoresFile: { ...input.scoresFile, scores }, rewrittenCount };
}
