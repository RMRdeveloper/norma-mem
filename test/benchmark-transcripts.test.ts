import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { gunzipSync } from "node:zlib";

import { ensureDir, randomSuffix, removePath, sha256File, writeTextFile } from "../scripts/benchmark/files.ts";
import { runManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import { computeDatasetHashes, computeHarnessHashes, gitCommitAndTree } from "../scripts/benchmark/snapshots.ts";
import { archiveSanitizedTranscripts, TRANSCRIPT_GZIP_THRESHOLD_BYTES } from "../scripts/benchmark/transcripts.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";
import { HASH_A } from "./benchmark-finalize-fixtures.test.ts";

function archiveSchemaManifest(
  report: ReturnType<typeof archiveSanitizedTranscripts>["report"],
): Record<string, unknown> {
  const git = gitCommitAndTree();
  return {
    schema_version: 1,
    run_id: "archive-test",
    eval_version: "v0.1",
    block: "search",
    mode: "full",
    evidence_eligible: true,
    dev: false,
    dataset_split: "all",
    simulated_user: false,
    date_started: "2027-01-01T00:00:00.000Z",
    date_finished: "2027-01-01T00:01:00.000Z",
    operator: "test-operator",
    snapshot_id: "snap-test",
    git_commit: git.commit,
    git_tree: git.tree,
    git_dirty: false,
    binary_source: "snapshot",
    binary_name: "norma",
    binary_sha256: HASH_A,
    binary_size_bytes: 1,
    binary_version: "norma 0.1.1",
    os: "Linux",
    arch: "x64",
    node_version: process.version,
    harness_node_version: process.version.slice(1),
    dataset_sha256: computeDatasetHashes(),
    rubric_sha256: {},
    harness_sha256: computeHarnessHashes(),
    overlays: [],
    seed: null,
    repetitions: 1,
    result_files: ["results.json"],
    report_path: "report.md",
    limitations: [],
    status: "completed",
    error: null,
    models: [],
    dsh: null,
    gate: { pass: true, failures: [] },
    counts: {},
    sanitization: report,
  };
}

test("archiving sanitized transcripts masks trace env values and gzips large traces with metadata", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    assert.equal(TRANSCRIPT_GZIP_THRESHOLD_BYTES, 50 * 1024 * 1024);
    writeTextFile(join(sourceRoot, "NUEVA", "rep-1", "turn-1.events.jsonl"), "hola\n");
    writeTextFile(
      join(sourceRoot, "GRANDE", "rep-1", "turn-1.events.jsonl"),
      `${"x".repeat(200)}\nACME_SECRET=valor-secreto\n`,
    );
    writeTextFile(join(destRoot, "OBSOLETA", "rep-1", "turn-1.events.jsonl"), "vieja\n");
    const archived = archiveSanitizedTranscripts({ sourceRoot, destRoot, maxUncompressedBytes: 100 });
    assert.equal(existsSync(join(destRoot, "OBSOLETA", "rep-1", "turn-1.events.jsonl")), false);
    assert.equal(archived.fileCount, 2);
    assert.equal(archived.report.rules.includes("env_value:ACME_SECRET"), true);
    assert.equal(
      archived.report.files["NUEVA/rep-1/turn-1.events.jsonl"],
      sha256File(join(destRoot, "NUEVA", "rep-1", "turn-1.events.jsonl")),
    );
    const archivedLarge = join(destRoot, "GRANDE", "rep-1", "turn-1.events.jsonl.gz");
    assert.equal(existsSync(archivedLarge), true);
    assert.equal(existsSync(join(destRoot, "GRANDE", "rep-1", "turn-1.events.jsonl")), false);
    assert.equal(archived.report.files["GRANDE/rep-1/turn-1.events.jsonl.gz"], sha256File(archivedLarge));
    const record = archived.report.compressed?.[0];
    assert.ok(record !== undefined);
    assert.equal(record.original_path, "GRANDE/rep-1/turn-1.events.jsonl");
    assert.equal(record.archived_path, "GRANDE/rep-1/turn-1.events.jsonl.gz");
    assert.equal(record.original_sha256, sha256File(join(sourceRoot, record.original_path)));
    assert.equal(record.original_size_bytes, statSync(join(sourceRoot, record.original_path)).size);
    assert.equal(record.sha256, sha256File(archivedLarge));
    assert.equal(record.size_bytes, statSync(archivedLarge).size);
    assert.equal(runManifestSchema.safeParse(archiveSchemaManifest(archived.report)).success, true);
  } finally {
    removePath(root);
  }
});

test("in-place transcript archiving removes the raw source after gzip compression", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-inplace-${randomSuffix()}`);
  const relDir = join("TAREA", "rep-1");
  const rawPath = join(root, relDir, "turn-1.events.jsonl");
  const gzPath = join(root, relDir, "turn-1.events.jsonl.gz");
  try {
    ensureDir(join(root, relDir));
    writeTextFile(rawPath, `${"x".repeat(200)}\nACME_SECRET=valor-secreto\n`);
    const archived = archiveSanitizedTranscripts({
      sourceRoot: root,
      destRoot: root,
      maxUncompressedBytes: 50,
    });
    assert.equal(existsSync(rawPath), false);
    assert.equal(existsSync(gzPath), true);
    const content = gunzipSync(readFileSync(gzPath)).toString("utf8");
    assert.equal(content.includes("valor-secreto"), false);
    assert.ok(content.includes("<env:ACME_SECRET>"));
    assert.deepEqual(Object.keys(archived.report.files), ["TAREA/rep-1/turn-1.events.jsonl.gz"]);
  } finally {
    removePath(root);
  }
});

test("trace environment union masks secrets across files while preserving JSON", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-union-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    writeTextFile(
      join(sourceRoot, "TAREA", "rep-1", "turn-1.final.txt"),
      [
        "DEBUG=true npm test",
        "NODE_ENV=test",
        "AUTH=true",
        "ACME_SECRET=valor-secreto",
        '{"ok":true,"debug":false,"mode":"test"}',
        "",
      ].join("\n"),
    );
    writeTextFile(
      join(sourceRoot, "TAREA", "rep-1", "turn-1.events.jsonl"),
      `${JSON.stringify({ type: "final", text: "valor-secreto", ok: true })}\n`,
    );
    const archived = archiveSanitizedTranscripts({ sourceRoot, destRoot });
    const storedFinal = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.final.txt"), "utf8");
    const storedEvents = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.events.jsonl"), "utf8");
    assert.equal(storedFinal.includes("valor-secreto"), false);
    assert.equal(storedEvents.includes("valor-secreto"), false);
    assert.ok(storedFinal.includes("<env:ACME_SECRET>"));
    assert.ok(storedEvents.includes("<env:ACME_SECRET>"));
    assert.ok(storedFinal.includes("DEBUG=true npm test"));
    assert.ok(storedFinal.includes("NODE_ENV=test"));
    assert.ok(storedFinal.includes("AUTH=<env:AUTH>"));
    const jsonLine = storedFinal.split("\n").find((line) => line.startsWith("{")) ?? "";
    assert.deepEqual(JSON.parse(jsonLine) as unknown, { ok: true, debug: false, mode: "test" });
    assert.deepEqual(JSON.parse(storedEvents.trim()) as unknown, {
      type: "final",
      text: "<env:ACME_SECRET>",
      ok: true,
    });
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET"));
    assert.equal(archived.report.rules.includes("env_value:DEBUG"), false);
    assert.equal(archived.report.rules.includes("env_value:NODE_ENV"), false);
    assert.ok(archived.report.rules.includes("env_value:AUTH"));
  } finally {
    removePath(root);
  }
});

test("archived trace environment masks numbered assignments and keeps scientific notation JSON valid", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-numbered-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    const event = JSON.stringify({ max_tokens: 1e21, ok: true });
    writeTextFile(
      join(sourceRoot, "TAREA", "rep-1", "turn-1.final.txt"),
      ["PASSWORD=very-long-base-secret", "PASSWORD_2=12345678", "MAX_TOKENS=1e+21", event, ""].join("\n"),
    );
    const archived = archiveSanitizedTranscripts({ sourceRoot, destRoot });
    const stored = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.final.txt"), "utf8");
    const [baseAssignment, numberedAssignment, maxTokensAssignment, jsonLine] = stored.trim().split("\n");
    assert.equal(baseAssignment, "PASSWORD=<env:PASSWORD>");
    assert.equal(numberedAssignment, "PASSWORD_2=<env:PASSWORD_2>");
    assert.equal(maxTokensAssignment, "MAX_TOKENS=<env:MAX_TOKENS>");
    assert.deepEqual(JSON.parse(jsonLine ?? "") as unknown, { max_tokens: 1e21, ok: true });
    assert.equal(stored.includes("very-long-base-secret"), false);
    assert.equal(stored.includes("12345678"), false);
    assert.ok(archived.report.rules.includes("env_value:PASSWORD"));
    assert.ok(archived.report.rules.includes("env_value:PASSWORD_2"));
    assert.ok(archived.report.rules.includes("env_value:MAX_TOKENS"));
  } finally {
    removePath(root);
  }
});

test("explicit environment keeps derived trace secrets under the same key", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-explicit-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    writeTextFile(
      join(sourceRoot, "TAREA", "rep-1", "turn-1.final.txt"),
      "ACME_SECRET=valor-secreto\nvalor visible otro-secreto\n",
    );
    const archived = archiveSanitizedTranscripts({
      sourceRoot,
      destRoot,
      environment: { ACME_SECRET: "otro-secreto" },
    });
    const stored = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.final.txt"), "utf8");
    assert.equal(stored.includes("valor-secreto"), false);
    assert.equal(stored.includes("otro-secreto"), false);
    assert.ok(stored.includes("<env:ACME_SECRET>"));
    assert.ok(stored.includes("<env:ACME_SECRET_2>"));
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET"));
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET_2"));
  } finally {
    removePath(root);
  }
});

test("trace environment union masks prefix secrets across files without suffix leaks", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-prefix-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    writeTextFile(join(sourceRoot, "TAREA", "rep-1", "turn-1.final.txt"), "ACME_SECRET=abcd\n");
    writeTextFile(
      join(sourceRoot, "TAREA", "rep-1", "turn-1.events.jsonl"),
      `ACME_SECRET=abcdef\n${JSON.stringify({ type: "final", text: "visible abcdef", ok: true })}\n`,
    );
    const archived = archiveSanitizedTranscripts({ sourceRoot, destRoot });
    const storedFinal = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.final.txt"), "utf8");
    const storedEvents = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.events.jsonl"), "utf8");
    assert.equal(storedFinal, "ACME_SECRET=<env:ACME_SECRET_2>\n");
    assert.equal(storedEvents.includes("abcdef"), false);
    assert.equal(storedEvents.includes("<env:ACME_SECRET>ef"), false);
    const [eventsAssignment, eventsJson] = storedEvents.trim().split("\n");
    assert.equal(eventsAssignment, "ACME_SECRET=<env:ACME_SECRET>");
    assert.deepEqual(JSON.parse(eventsJson ?? "") as unknown, {
      type: "final",
      text: "visible <env:ACME_SECRET>",
      ok: true,
    });
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET"));
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET_2"));
  } finally {
    removePath(root);
  }
});

test("explicit environment longer than derived trace secret does not leak its suffix", () => {
  const root = join(defaultTmpEvalRoot(), `test-transcripts-prefix-explicit-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    writeTextFile(
      join(sourceRoot, "TAREA", "rep-1", "turn-1.final.txt"),
      "ACME_SECRET=valor-secreto\nvisible valor-secreto-123\n",
    );
    const archived = archiveSanitizedTranscripts({
      sourceRoot,
      destRoot,
      environment: { ACME_SECRET: "valor-secreto-123" },
    });
    const stored = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.final.txt"), "utf8");
    assert.equal(stored, "ACME_SECRET=<env:ACME_SECRET>\nvisible <env:ACME_SECRET_2>\n");
    assert.equal(stored.includes("-123"), false);
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET"));
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET_2"));
  } finally {
    removePath(root);
  }
});
