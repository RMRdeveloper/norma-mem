import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";

export function resolveEvidence(runDir: string, reference: string, transcriptRoot: string): string | null {
  const cleanReference = reference.split("#")[0] ?? reference;
  let target: string;
  let allowedRoot: string;
  if (cleanReference.startsWith("artifact:")) {
    target = join(runDir, cleanReference.slice("artifact:".length));
    allowedRoot = resolve(runDir);
  } else if (cleanReference.startsWith("transcripts/")) {
    target = join(transcriptRoot, cleanReference.slice("transcripts/".length));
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
