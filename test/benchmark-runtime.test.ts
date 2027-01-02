import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { BinaryVerifier, createDevBinary } from "../scripts/benchmark/binary.ts";
import { isBenchmarkError } from "../scripts/benchmark/errors.ts";
import { randomSuffix, removePath, writeTextFile } from "../scripts/benchmark/files.ts";
import {
  computeTimeToFirstRule,
  countToolCalls,
  expectedLatencyMeasurements,
  findSuccessfulApprovalResult,
  parseEventsJsonl,
  p95Index,
} from "../scripts/benchmark/metrics.ts";
import { runGoldenOnly } from "../scripts/benchmark/run-golden.ts";
import { assertNoRealSecret, environmentSnapshotFromText, sanitizeText } from "../scripts/benchmark/sanitize.ts";
import { evaluateLatencyGate, percentile95 } from "../scripts/benchmark/search-latency.ts";
import type { LatencyMeasurement } from "../scripts/benchmark/search-types.ts";
import type { GoldenSet } from "../scripts/benchmark/task-types.ts";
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

test("environment snapshot only derives sensitive keys and preserves JSON booleans", () => {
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
  assert.deepEqual(snapshot, { ACME_SECRET: "valor-secreto", SESSION_COOKIE: "cookie-123" });
  const sanitized = sanitizeText(trace, { environment: snapshot });
  assert.equal(sanitized.text.includes("<env:DEBUG>"), false);
  assert.equal(sanitized.text.includes("<env:NODE_ENV>"), false);
  assert.equal(sanitized.text.includes("<env:AUTH>"), false);
  assert.equal(sanitized.text.includes("<env:API_KEY>"), false);
  assert.ok(sanitized.text.includes("<env:ACME_SECRET>"));
  assert.ok(sanitized.text.includes("<env:SESSION_COOKIE>"));
  const jsonLine = sanitized.text.split("\n").at(-1) ?? "";
  assert.deepEqual(JSON.parse(jsonLine) as unknown, { ok: true, debug: false, mode: "test" });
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

test("events.jsonl parsing and time_to_first_rule use two turns and one successful approval tool_result", () => {
  const lines = [
    { type: "tool_call", id: "c1", name: "norma_review_proposal" },
    { type: "tool_result", call_id: "c1", isError: false },
    { type: "tool_call", id: "c2", name: "norma_approve_proposal" },
    { type: "tool_result", call_id: "c2", isError: false },
  ];
  const events = parseEventsJsonl(lines.map((line) => JSON.stringify(line)).join("\n"));
  assert.equal(countToolCalls(events), 2);
  assert.equal(findSuccessfulApprovalResult(events)?.index, 3);
  const passed = computeTimeToFirstRule({
    events,
    eventTimesMs: [100, 200, 300, 6000],
    t0Ms: 1000,
    confirmations: 1,
  });
  assert.equal(passed.observed, true);
  assert.equal(passed.pass, true);
  assert.equal(passed.elapsed_ms, 5000);
  assert.equal(passed.includes_dsh_startup, true);
  const noConfirmation = computeTimeToFirstRule({
    events,
    eventTimesMs: [100, 200, 300, 6000],
    t0Ms: 1000,
    confirmations: 0,
  });
  assert.equal(noConfirmation.observed, false);
  const notReady = computeTimeToFirstRule({
    events,
    eventTimesMs: [100, 200, 300, 181500],
    t0Ms: 1000,
    confirmations: 1,
  });
  assert.equal(notReady.observed, true);
  assert.equal(notReady.pass, false);
  const missing = computeTimeToFirstRule({
    events: parseEventsJsonl(JSON.stringify({ type: "tool_call", id: "c1", name: "norma_approve_proposal" })),
    eventTimesMs: [100],
    t0Ms: 0,
    confirmations: 1,
  });
  assert.equal(missing.observed, false);
  assert.equal(missing.reason, "approve_tool_result_missing");
  assert.throws(
    () => parseEventsJsonl("{broken"),
    (error: unknown) => isBenchmarkError(error) && error.code === "events_jsonl_invalid",
  );
});

function latencyCombination(input: {
  readonly iface: "cli" | "mcp";
  readonly command: "search" | "context";
  readonly locale: "es" | "en-US";
  readonly p95: number;
  readonly n?: number;
}): LatencyMeasurement {
  const n = input.n ?? 400;
  return {
    interface: input.iface,
    command: input.command,
    locale: input.locale,
    queries_count: 40,
    warmups: 5,
    passes: 10,
    n,
    p95_ms: input.p95,
    durations_ms: Array.from({ length: n }, () => 100),
    errors: [],
  };
}

test("latency p95 uses sorted[ceil(0.95*n)-1], fixed denominator and 8-combination gate", () => {
  const values = Array.from({ length: 400 }, (_value, index) => index + 1);
  assert.equal(p95Index(400), 379);
  assert.equal(percentile95(values), 380);
  assert.equal(p95Index(200), 189);
  assert.equal(percentile95(values.slice(0, 200)), 190);
  assert.equal(expectedLatencyMeasurements(40, 10), 400);
  assert.equal(expectedLatencyMeasurements(20, 10), 200);
  const validCombinations: LatencyMeasurement[] = [
    latencyCombination({ iface: "cli", command: "search", locale: "es", p95: 200 }),
    latencyCombination({ iface: "cli", command: "context", locale: "es", p95: 210 }),
    latencyCombination({ iface: "cli", command: "search", locale: "en-US", p95: 220 }),
    latencyCombination({ iface: "cli", command: "context", locale: "en-US", p95: 230 }),
    latencyCombination({ iface: "mcp", command: "search", locale: "es", p95: 40 }),
    latencyCombination({ iface: "mcp", command: "context", locale: "es", p95: 41 }),
    latencyCombination({ iface: "mcp", command: "search", locale: "en-US", p95: 42 }),
    latencyCombination({ iface: "mcp", command: "context", locale: "en-US", p95: 43 }),
  ];
  assert.deepEqual(
    evaluateLatencyGate({ combinations: validCombinations, expectedQueriesByLocale: { es: 40, "en-US": 40 } }),
    [],
  );
  const slow = validCombinations.map((item, index) => (index === 0 ? { ...item, p95_ms: 1000 } : item));
  assert.ok(
    evaluateLatencyGate({ combinations: slow, expectedQueriesByLocale: { es: 40, "en-US": 40 } }).some((item) =>
      item.startsWith("latency_p95"),
    ),
  );
  const short = validCombinations.map((item, index) =>
    index === 1 ? { ...item, n: 399, durations_ms: item.durations_ms.slice(0, 399) } : item,
  );
  assert.ok(
    evaluateLatencyGate({ combinations: short, expectedQueriesByLocale: { es: 40, "en-US": 40 } }).some((item) =>
      item.startsWith("latency_n"),
    ),
  );
  assert.ok(
    evaluateLatencyGate({
      combinations: validCombinations.slice(1),
      expectedQueriesByLocale: { es: 40, "en-US": 40 },
    }).some((item) => item.startsWith("latency_combinations")),
  );
});

test("golden_only mode runs on a synthetic fixture distinct from the frozen 36-sample golden set", async () => {
  const synthetic: GoldenSet = {
    schema_version: 1,
    description: "synthetic test fixture",
    ambiguous_terms: { es: ["cliente"], "en-US": ["customer"] },
    positive_codes: ["url"],
    samples: [
      {
        id: "SYN-NEG-01",
        locale: "es",
        kind: "negative",
        ambiguous_term: "cliente",
        rule_id: "REG-GLD-SYN-001",
        title: "Atención al cliente",
        body: "Cada cliente recibe una respuesta en dos días hábiles.",
        rationale: "Explica el trato comercial.",
        expected_codes: [],
      },
      {
        id: "SYN-POS-01",
        locale: "es",
        kind: "positive",
        warning_code: "url",
        rule_id: "REG-GLD-SYN-002",
        title: "Enlace de consulta",
        body: "El procedimiento está publicado en https://example.invalid/aviso y se revisa cada trimestre.",
        rationale: "Incluye un enlace de consulta.",
        expected_codes: ["url"],
      },
    ],
  };
  const binary = createDevBinary();
  const result = await runGoldenOnly({
    binary,
    verifier: new BinaryVerifier(),
    runId: `test-synthetic-golden-${process.pid}`,
    goldenSet: synthetic,
  });
  assert.equal(result.mode, "golden_only");
  assert.equal(result.samples_total, 2);
  const negative = result.samples.find((sample) => sample.id === "SYN-NEG-01");
  const positive = result.samples.find((sample) => sample.id === "SYN-POS-01");
  assert.ok(negative !== undefined && positive !== undefined);
  assert.equal(negative.warnings.length, 0);
  assert.ok(positive.warning_codes.includes("url"));
  assert.equal(result.ambiguous_false_positives, 0);
  assert.equal(result.gate.pass, true);
  assert.equal(result.limitations.length > 0, true);
});
