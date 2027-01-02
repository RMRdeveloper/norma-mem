import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import type { RubricScoresFile } from "./rubric-schema.ts";

const TRANSCRIPTS_PREFIX = "transcripts/";
const FRAGMENT_SEPARATOR = "#";
const ARTIFACT_PREFIX = "artifact:";
const ARTIFACT_TRANSCRIPTS_PREFIX = `${ARTIFACT_PREFIX}${TRANSCRIPTS_PREFIX}`;
const DRIVE_PREFIX_PATTERN = /^[A-Za-z]:\//u;

function normalizePosixRelativePath(rawPath: string): string | null {
  const slashPath = rawPath.replaceAll("\\", "/");
  if (slashPath.length === 0 || slashPath.startsWith("/") || DRIVE_PREFIX_PATTERN.test(slashPath)) {
    return null;
  }
  const segments: string[] = [];
  for (const segment of slashPath.split("/")) {
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment === "..") {
      if (segments.length === 0) {
        return null;
      }
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments.length === 0 ? null : segments.join("/");
}

export function resolveEvidence(runDir: string, reference: string, transcriptRoot: string): string | null {
  const cleanReference = (reference.split(FRAGMENT_SEPARATOR)[0] ?? reference).replaceAll("\\", "/");
  let relativePath: string | null;
  let allowedRoot: string;
  if (cleanReference.startsWith(ARTIFACT_PREFIX)) {
    relativePath = normalizePosixRelativePath(cleanReference.slice(ARTIFACT_PREFIX.length));
    allowedRoot = resolve(runDir);
  } else if (cleanReference.startsWith(TRANSCRIPTS_PREFIX)) {
    relativePath = normalizePosixRelativePath(cleanReference.slice(TRANSCRIPTS_PREFIX.length));
    allowedRoot = resolve(transcriptRoot);
  } else {
    return null;
  }
  if (relativePath === null) {
    return null;
  }
  const resolved = resolve(join(allowedRoot, relativePath));
  const rel = relative(allowedRoot, resolved);
  if (rel.length === 0 || rel.split(/[\\/]/u).includes("..") || resolve(allowedRoot, rel) !== resolved) {
    return null;
  }
  return existsSync(resolved) ? resolved : null;
}

interface TranscriptEvidenceTarget {
  readonly prefix: string;
  readonly relativePath: string;
}

function transcriptEvidenceTarget(cleanReference: string): TranscriptEvidenceTarget | null {
  if (cleanReference.startsWith(ARTIFACT_PREFIX)) {
    const normalizedPath = normalizePosixRelativePath(cleanReference.slice(ARTIFACT_PREFIX.length));
    if (normalizedPath === null || !normalizedPath.startsWith(TRANSCRIPTS_PREFIX)) {
      return null;
    }
    return {
      prefix: ARTIFACT_TRANSCRIPTS_PREFIX,
      relativePath: normalizedPath.slice(TRANSCRIPTS_PREFIX.length),
    };
  }
  if (!cleanReference.startsWith(TRANSCRIPTS_PREFIX)) {
    return null;
  }
  const relativePath = normalizePosixRelativePath(cleanReference.slice(TRANSCRIPTS_PREFIX.length));
  if (relativePath === null) {
    return null;
  }
  return { prefix: TRANSCRIPTS_PREFIX, relativePath };
}

export function rewriteEvidenceReference(reference: string, archivedPaths: Readonly<Record<string, string>>): string {
  const separatorIndex = reference.indexOf(FRAGMENT_SEPARATOR);
  const cleanReference = (separatorIndex === -1 ? reference : reference.slice(0, separatorIndex)).replaceAll("\\", "/");
  const fragment = separatorIndex === -1 ? "" : reference.slice(separatorIndex);
  const target = transcriptEvidenceTarget(cleanReference);
  if (target === null) {
    return reference;
  }
  const archivedPath = archivedPaths[target.relativePath];
  if (archivedPath === undefined) {
    return reference;
  }
  const candidate = `${target.prefix}${archivedPath}${fragment}`;
  return candidate === reference ? reference : candidate;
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
