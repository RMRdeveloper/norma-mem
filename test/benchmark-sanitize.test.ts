import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { isBenchmarkError } from "../scripts/benchmark/errors.ts";
import { randomSuffix, removePath, writeTextFile } from "../scripts/benchmark/files.ts";
import {
  assertNoRealSecret,
  environmentSnapshotFromText,
  environmentSnapshotFromTexts,
  sanitizeText,
} from "../scripts/benchmark/sanitize.ts";
import { archiveSanitizedTranscripts } from "../scripts/benchmark/transcripts.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";

test("sanitization masks user paths, emails, env values and token patterns", () => {
  const home = homedir();
  const raw = [
    `${home}/projects/norma-mem/benchmark`,
    "contacto: ana@example.invalid",
    "token sk-abc12345 y ghp_abcdef123456",
    "Authorization: Bearer abcdef123456",
    "SIGNPATH_TOKEN=xyz y API_KEY: super-secreta",
    "valor env: top-secret-value",
  ].join("\n");
  const result = sanitizeText(raw, { environment: { DEMO_SECRET: "top-secret-value" } });
  assert.equal(result.report.applied, true);
  assert.equal(result.report.replacements_count > 0, true);
  assert.ok(result.rules.includes("review_token") === false);
  assert.ok(result.rules.includes("email"));
  assert.ok(result.rules.includes("sk_token"));
  assert.ok(result.rules.includes("ghp_token"));
  assert.ok(result.rules.includes("bearer_token"));
  assert.ok(result.rules.includes("signpath_env"));
  assert.ok(result.rules.includes("api_key"));
  assert.ok(result.rules.includes("env_value:DEMO_SECRET"));
  assert.equal(result.text.includes("ana@example.invalid"), false);
  assert.equal(result.text.includes("sk-abc12345"), false);
  assert.equal(result.text.includes("abcdef123456"), false);
  assert.equal(result.text.includes("super-secreta"), false);
  assert.equal(result.text.includes("top-secret-value"), false);
  assert.equal(result.text.includes(home), false);
  assert.throws(
    () => assertNoRealSecret("-----BEGIN PRIVATE KEY-----\nabc"),
    (error: unknown) => isBenchmarkError(error) && error.code === "secret_detected",
  );
});

test("environment snapshot derives every sensitive key value and preserves JSON booleans", () => {
  const trace = [
    "DEBUG=true npm test",
    "NODE_ENV=test",
    "AUTH=true",
    "API_KEY=1234",
    "ACME_SECRET=valor-secreto",
    "SESSION_COOKIE=cookie-123",
    '{"ok":true,"debug":false,"mode":"test"}',
  ].join("\n");
  const snapshot = environmentSnapshotFromText(trace);
  assert.deepEqual(snapshot, {
    AUTH: "true",
    API_KEY: "1234",
    ACME_SECRET: "valor-secreto",
    SESSION_COOKIE: "cookie-123",
  });
  const sanitized = sanitizeText(trace, { environment: snapshot });
  assert.equal(sanitized.text.includes("<env:DEBUG>"), false);
  assert.equal(sanitized.text.includes("<env:NODE_ENV>"), false);
  assert.ok(sanitized.text.includes("AUTH=<env:AUTH>"));
  assert.equal(sanitized.text.includes("1234"), false);
  assert.ok(sanitized.text.includes("<env:ACME_SECRET>"));
  assert.ok(sanitized.text.includes("<env:SESSION_COOKIE>"));
  assert.ok(sanitized.rules.includes("env_value:AUTH"));
  assert.ok(sanitized.rules.includes("env_value:API_KEY"));
  assert.ok(sanitized.rules.includes("env_value:ACME_SECRET"));
  assert.ok(sanitized.rules.includes("env_value:SESSION_COOKIE"));
  assert.equal(sanitized.rules.includes("env_value:DEBUG"), false);
  assert.equal(sanitized.rules.includes("env_value:NODE_ENV"), false);
  const jsonLine = sanitized.text.split("\n").at(-1) ?? "";
  assert.deepEqual(JSON.parse(jsonLine) as unknown, { ok: true, debug: false, mode: "test" });
});

test("sanitization masks numeric, boolean and mode secrets under sensitive keys without breaking JSON", () => {
  assert.deepEqual(environmentSnapshotFromText("PASSWORD=12345678"), { PASSWORD: "12345678" });
  assert.deepEqual(environmentSnapshotFromText("ACCESS_TOKEN=123456"), { ACCESS_TOKEN: "123456" });
  const trace = [
    "PASSWORD=12345678",
    "ACCESS_TOKEN=123456",
    '{"ok":true,"count":12345678,"mode":"test","text":"PASSWORD=12345678"}',
  ].join("\n");
  const snapshot = environmentSnapshotFromText(trace);
  assert.deepEqual(snapshot, { PASSWORD: "12345678", ACCESS_TOKEN: "123456" });
  const sanitized = sanitizeText(trace, { environment: snapshot });
  const lines = sanitized.text.split("\n");
  assert.equal(lines[0], "PASSWORD=<env:PASSWORD>");
  assert.equal(lines[1], "ACCESS_TOKEN=<env:ACCESS_TOKEN>");
  assert.deepEqual(JSON.parse(lines[2] ?? "") as unknown, {
    ok: true,
    count: 12345678,
    mode: "test",
    text: "PASSWORD=<env:PASSWORD>",
  });
  assert.ok(sanitized.rules.includes("env_value:PASSWORD"));
  assert.ok(sanitized.rules.includes("env_value:ACCESS_TOKEN"));
  assert.equal(sanitized.report.replacements_count, 3);
  const explicit = sanitizeText('ACME_SECRET=test\n{"ok":true,"mode":"test"}', {
    environment: { ACME_SECRET: "test" },
  });
  assert.equal(explicit.text.includes("ACME_SECRET=test"), false);
  assert.ok(explicit.text.includes("ACME_SECRET=<env:ACME_SECRET>"));
  assert.ok(explicit.rules.includes("env_value:ACME_SECRET"));
  assert.equal(explicit.report.replacements_count, 1);
  assert.deepEqual(JSON.parse(explicit.text.split("\n")[1] ?? "") as unknown, { ok: true, mode: "test" });
  const shortSecret = sanitizeText("PASSWORD=abc\nabc visible", {
    environment: environmentSnapshotFromText("PASSWORD=abc"),
  });
  assert.equal(shortSecret.text, "PASSWORD=<env:PASSWORD>\nabc visible");
  assert.ok(shortSecret.rules.includes("env_value:PASSWORD"));
});

test("environment sanitization replaces longest secret values first to avoid prefix leaks", () => {
  const snapshot = environmentSnapshotFromTexts(["ACME_SECRET=abcd", "ACME_SECRET=abcdef"]);
  assert.deepEqual(snapshot, { ACME_SECRET: "abcd", ACME_SECRET_2: "abcdef" });
  const sanitized = sanitizeText("visible abcdef\nvisible abcd", { environment: snapshot });
  assert.equal(sanitized.text, "visible <env:ACME_SECRET_2>\nvisible <env:ACME_SECRET>");
  assert.ok(sanitized.rules.includes("env_value:ACME_SECRET"));
  assert.ok(sanitized.rules.includes("env_value:ACME_SECRET_2"));
  const explicit = sanitizeText("visible valor-secreto-123\nvisible valor-secreto", {
    environment: { ACME_SECRET: "valor-secreto", ACME_SECRET_2: "valor-secreto-123" },
  });
  assert.equal(explicit.text, "visible <env:ACME_SECRET_2>\nvisible <env:ACME_SECRET>");
});

test("sanitization preserves JSON validity for escaped quoted assignments", () => {
  const line = JSON.stringify({ type: "final", text: 'ACME_SECRET="test"', ok: true });
  assert.deepEqual(environmentSnapshotFromText(line), { ACME_SECRET: "test" });
  const explicit = sanitizeText(line, { environment: { ACME_SECRET: "test" } });
  assert.deepEqual(JSON.parse(explicit.text) as unknown, {
    type: "final",
    text: 'ACME_SECRET="<env:ACME_SECRET>"',
    ok: true,
  });
  assert.ok(explicit.rules.includes("env_value:ACME_SECRET"));
  const numericLine = JSON.stringify({ type: "final", text: 'PASSWORD="12345678"' });
  assert.deepEqual(environmentSnapshotFromText(numericLine), { PASSWORD: "12345678" });
  const numeric = sanitizeText(numericLine, { environment: environmentSnapshotFromText(numericLine) });
  assert.deepEqual(JSON.parse(numeric.text) as unknown, {
    type: "final",
    text: 'PASSWORD="<env:PASSWORD>"',
  });
  assert.ok(numeric.rules.includes("env_value:PASSWORD"));
});

test("sanitization masks numbered sensitive assignments when the base key exists", () => {
  const trace = "PASSWORD=very-long-base-secret\nPASSWORD_2=12345678";
  const snapshot = environmentSnapshotFromText(trace);
  assert.deepEqual(snapshot, { PASSWORD: "very-long-base-secret", PASSWORD_2: "12345678" });
  const sanitized = sanitizeText(trace, { environment: snapshot });
  assert.equal(sanitized.text, "PASSWORD=<env:PASSWORD>\nPASSWORD_2=<env:PASSWORD_2>");
  assert.equal(sanitized.text.includes("very-long-base-secret"), false);
  assert.equal(sanitized.text.includes("12345678"), false);
  assert.ok(sanitized.rules.includes("env_value:PASSWORD"));
  assert.ok(sanitized.rules.includes("env_value:PASSWORD_2"));
  assert.equal(sanitized.report.replacements_count, 2);
});

test("sanitization treats scientific-notation JSON numbers as common env values", () => {
  const event = JSON.stringify({ max_tokens: 1e21, ok: true });
  assert.equal(event, '{"max_tokens":1e+21,"ok":true}');
  const trace = `MAX_TOKENS=1e+21\n${event}`;
  const snapshot = environmentSnapshotFromText(trace);
  assert.deepEqual(snapshot, { MAX_TOKENS: "1e+21" });
  const sanitized = sanitizeText(trace, { environment: snapshot });
  assert.equal(sanitized.text, 'MAX_TOKENS=<env:MAX_TOKENS>\n{"max_tokens":1e+21,"ok":true}');
  assert.deepEqual(JSON.parse(sanitized.text.split("\n")[1] ?? "") as unknown, {
    max_tokens: 1e21,
    ok: true,
  });
  assert.deepEqual(sanitized.rules, ["env_value:MAX_TOKENS"]);
  assert.equal(sanitized.report.replacements_count, 1);
  for (const numericValue of ["-1.5e-7", "2.5E+3"]) {
    const numericTrace = `MAX_TOKENS=${numericValue}\n{"value":${numericValue}}`;
    const numeric = sanitizeText(numericTrace, { environment: { MAX_TOKENS: numericValue } });
    assert.equal(numeric.text, `MAX_TOKENS=<env:MAX_TOKENS>\n{"value":${numericValue}}`);
    assert.deepEqual(numeric.rules, ["env_value:MAX_TOKENS"]);
  }
});

test("archived transcripts mask environment values present in trace content", () => {
  const root = join(defaultTmpEvalRoot(), `test-archive-env-${randomSuffix()}`);
  const sourceRoot = join(root, "source");
  const destRoot = join(root, "dest");
  try {
    writeTextFile(join(sourceRoot, "TAREA", "rep-1", "turn-1.final.txt"), "ACME_SECRET=valor-secreto\nresto intacto\n");
    const archived = archiveSanitizedTranscripts({ sourceRoot, destRoot });
    const stored = readFileSync(join(destRoot, "TAREA", "rep-1", "turn-1.final.txt"), "utf8");
    assert.equal(stored.includes("valor-secreto"), false);
    assert.ok(stored.includes("<env:ACME_SECRET>"));
    assert.ok(stored.includes("resto intacto"));
    assert.ok(archived.report.rules.includes("env_value:ACME_SECRET"));
    assert.equal(archived.report.replacements_count >= 1, true);
  } finally {
    removePath(root);
  }
});
