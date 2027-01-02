import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";

import { randomSuffix, removePath, writeTextFile } from "../scripts/benchmark/files.ts";
import { resolveEvidence, rewriteEvidenceReference } from "../scripts/benchmark/rubric-evidence.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";

test("rubric evidence resolves normalized relative paths", () => {
  const root = join(defaultTmpEvalRoot(), `test-evidence-normalize-${randomSuffix()}`);
  try {
    const runDir = join(root, "run");
    const transcriptRoot = join(runDir, "transcripts");
    writeTextFile(join(transcriptRoot, "README.md"), "referencia\n");
    const resolvedEvents = join(transcriptRoot, "T", "rep-1", "turn-1.events.jsonl");
    writeTextFile(resolvedEvents, "{}\n");
    assert.equal(resolveEvidence(runDir, "transcripts/./README.md", transcriptRoot), join(transcriptRoot, "README.md"));
    const artifactBackslashes = "artifact:transcripts\\T\\rep-1\\turn-1.events.jsonl#event-1";
    const transcriptBackslashes = "transcripts\\T\\rep-1\\turn-1.events.jsonl#event-1";
    const artifactDot = "artifact:./transcripts/T/rep-1/turn-1.events.jsonl#event-1";
    const artifactParent = "artifact:x/../transcripts/T/rep-1/turn-1.events.jsonl#event-1";
    assert.equal(resolveEvidence(runDir, artifactBackslashes, transcriptRoot), resolvedEvents);
    assert.equal(resolveEvidence(runDir, transcriptBackslashes, transcriptRoot), resolvedEvents);
    assert.equal(resolveEvidence(runDir, artifactDot, transcriptRoot), resolvedEvents);
    assert.equal(resolveEvidence(runDir, artifactParent, transcriptRoot), resolvedEvents);
    assert.equal(
      resolveEvidence(runDir, "transcripts/T/rep-1/../rep-1/./turn-1.events.jsonl#event-1", transcriptRoot),
      resolvedEvents,
    );
    assert.equal(resolveEvidence(runDir, "transcripts/../README.md", transcriptRoot), null);
  } finally {
    removePath(root);
  }
});

test("rubric evidence rewrites normalized transcript and artifact references", () => {
  const archivedPaths = { "T/rep-1/turn-1.events.jsonl": "T/rep-1/turn-1.events.jsonl.gz" };
  const artifactBackslashes = "artifact:transcripts\\T\\rep-1\\turn-1.events.jsonl#event-1";
  const transcriptBackslashes = "transcripts\\T\\rep-1\\turn-1.events.jsonl#event-1";
  const artifactDot = "artifact:./transcripts/T/rep-1/turn-1.events.jsonl#event-1";
  const artifactParent = "artifact:x/../transcripts/T/rep-1/turn-1.events.jsonl#event-1";
  assert.equal(
    rewriteEvidenceReference("transcripts/T/rep-1/./turn-1.events.jsonl#event-1", archivedPaths),
    "transcripts/T/rep-1/turn-1.events.jsonl.gz#event-1",
  );
  assert.equal(
    rewriteEvidenceReference(artifactBackslashes, archivedPaths),
    "artifact:transcripts/T/rep-1/turn-1.events.jsonl.gz#event-1",
  );
  assert.equal(
    rewriteEvidenceReference(transcriptBackslashes, archivedPaths),
    "transcripts/T/rep-1/turn-1.events.jsonl.gz#event-1",
  );
  assert.equal(
    rewriteEvidenceReference("transcripts/T/rep-1/../rep-1/./turn-1.events.jsonl#event-2", archivedPaths),
    "transcripts/T/rep-1/turn-1.events.jsonl.gz#event-2",
  );
  assert.equal(
    rewriteEvidenceReference(artifactDot, archivedPaths),
    "artifact:transcripts/T/rep-1/turn-1.events.jsonl.gz#event-1",
  );
  assert.equal(
    rewriteEvidenceReference(artifactParent, archivedPaths),
    "artifact:transcripts/T/rep-1/turn-1.events.jsonl.gz#event-1",
  );
  const escaping = "transcripts/../T/rep-1/turn-1.events.jsonl#event-1";
  assert.equal(rewriteEvidenceReference(escaping, archivedPaths), escaping);
  const escapingArtifact = "artifact:../transcripts/T/rep-1/turn-1.events.jsonl#event-1";
  assert.equal(rewriteEvidenceReference(escapingArtifact, archivedPaths), escapingArtifact);
  const nonTranscriptArtifact = "artifact:other/transcripts/T/rep-1/turn-1.events.jsonl#event-1";
  assert.equal(rewriteEvidenceReference(nonTranscriptArtifact, archivedPaths), nonTranscriptArtifact);
});
