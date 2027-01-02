import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";

import { randomSuffix, removePath, writeTextFile } from "../scripts/benchmark/files.ts";
import { resolveEvidence, rewriteEvidenceReference } from "../scripts/benchmark/rubric-evidence.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";

test("rubric evidence resolves and rewrites normalized relative paths", () => {
  const root = join(defaultTmpEvalRoot(), `test-evidence-normalize-${randomSuffix()}`);
  try {
    const runDir = join(root, "run");
    const transcriptRoot = join(runDir, "transcripts");
    writeTextFile(join(transcriptRoot, "README.md"), "referencia\n");
    writeTextFile(join(transcriptRoot, "T", "rep-1", "turn-1.events.jsonl"), "{}\n");
    const archivedPaths = { "T/rep-1/turn-1.events.jsonl": "T/rep-1/turn-1.events.jsonl.gz" };
    assert.equal(resolveEvidence(runDir, "transcripts/./README.md", transcriptRoot), join(transcriptRoot, "README.md"));
    const resolvedEvents = join(transcriptRoot, "T", "rep-1", "turn-1.events.jsonl");
    const artifactBackslashes = "artifact:transcripts\\T\\rep-1\\turn-1.events.jsonl#event-1";
    const transcriptBackslashes = "transcripts\\T\\rep-1\\turn-1.events.jsonl#event-1";
    assert.equal(resolveEvidence(runDir, artifactBackslashes, transcriptRoot), resolvedEvents);
    assert.equal(resolveEvidence(runDir, transcriptBackslashes, transcriptRoot), resolvedEvents);
    assert.equal(
      resolveEvidence(runDir, "transcripts/T/rep-1/../rep-1/./turn-1.events.jsonl#event-1", transcriptRoot),
      resolvedEvents,
    );
    assert.equal(resolveEvidence(runDir, "transcripts/../README.md", transcriptRoot), null);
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
    const escaping = "transcripts/../T/rep-1/turn-1.events.jsonl#event-1";
    assert.equal(rewriteEvidenceReference(escaping, archivedPaths), escaping);
  } finally {
    removePath(root);
  }
});
