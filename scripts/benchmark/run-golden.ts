import { join } from "node:path";
import { performance } from "node:perf_hooks";

import { mapSequential } from "./async-utils.ts";
import type { BinarySpec, BinaryVerifier } from "./binary.ts";
import { loadCorpusRules, loadFixtureDefinitions, loadLatencyRules } from "./data.ts";
import { environmentError } from "./errors.ts";
import { randomSuffix, removePath } from "./files.ts";
import type { FixtureCatalogs } from "./fixture-actions.ts";
import { cloneResolvedFixture, materializeFixture } from "./fixtures.ts";
import { McpClient } from "./mcp-client.ts";
import type { GoldenSample, GoldenSet } from "./task-types.ts";
import type { ResolvedFixture } from "./types.ts";
import { isRecord } from "./validation-types.ts";
import { defaultTmpEvalRoot } from "./workspace-guard.ts";

export interface GoldenWarning {
  readonly code: string;
  readonly field: string;
  readonly term: string;
}

export interface GoldenSampleResult {
  readonly id: string;
  readonly locale: string;
  readonly kind: string;
  readonly rule_id: string;
  readonly ambiguous_term?: string;
  readonly expected_codes: readonly string[];
  readonly warnings: readonly GoldenWarning[];
  readonly warning_codes: readonly string[];
  readonly missing_expected: readonly string[];
  readonly unexpected_warning_codes: readonly string[];
  readonly unexpected_warnings: readonly GoldenWarning[];
  readonly fp_count: number;
  readonly error: string | null;
}

export interface GoldenRunResult {
  readonly block: "proposal-language";
  readonly mode: "golden_only";
  readonly samples_total: number;
  readonly samples: readonly GoldenSampleResult[];
  readonly warnings_totales: number;
  readonly falsos_positivos: number;
  readonly fp_rate: number;
  readonly ambiguous_false_positives: number;
  readonly missing_expected_total: number;
  readonly gate: { readonly pass: boolean; readonly failures: readonly string[] };
  readonly counts: Readonly<Record<string, number>>;
  readonly fixture_resolved: readonly Record<string, unknown>[];
  readonly limitations: readonly string[];
  readonly duration_ms: number;
}

export interface GoldenRunInput {
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  readonly runId: string;
  readonly goldenSet: GoldenSet;
  readonly tmpRoot?: string;
}

function parseWarnings(payload: Record<string, unknown>): readonly GoldenWarning[] {
  const raw = payload["language_warnings"];
  if (!Array.isArray(raw)) {
    return [];
  }
  const warnings: GoldenWarning[] = [];
  for (const item of raw) {
    if (
      isRecord(item) &&
      typeof item["code"] === "string" &&
      typeof item["field"] === "string" &&
      typeof item["term"] === "string"
    ) {
      warnings.push({ code: item["code"], field: item["field"], term: item["term"] });
    } else {
      throw environmentError(
        "golden_invalid_warning",
        "norma_propose_change returned an invalid language_warnings entry",
      );
    }
  }
  return warnings;
}

function summarizeSample(
  sample: GoldenSample,
  warnings: readonly GoldenWarning[],
  error: string | null,
): GoldenSampleResult {
  const warningCodes = [...new Set(warnings.map((warning) => warning.code))];
  const expectedSet = new Set(sample.expected_codes);
  const actualSet = new Set(warningCodes);
  const missingExpected = sample.expected_codes.filter((code) => !actualSet.has(code));
  const unexpectedWarnings = warnings.filter((warning) => !expectedSet.has(warning.code));
  const unexpectedCodes = [...new Set(unexpectedWarnings.map((warning) => warning.code))];
  const fpCount = sample.kind === "negative" ? warnings.length : unexpectedWarnings.length;
  return {
    id: sample.id,
    locale: sample.locale,
    kind: sample.kind,
    rule_id: sample.rule_id,
    ...(sample.ambiguous_term === undefined ? {} : { ambiguous_term: sample.ambiguous_term }),
    expected_codes: sample.expected_codes,
    warnings,
    warning_codes: warningCodes,
    missing_expected: missingExpected,
    unexpected_warning_codes: unexpectedCodes,
    unexpected_warnings: unexpectedWarnings,
    fp_count: fpCount,
    error,
  };
}

async function runSample(input: {
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  readonly workspace: string;
  readonly sample: GoldenSample;
}): Promise<GoldenSampleResult> {
  const client = await McpClient.start({
    binary: input.binary,
    guard: { workspaceRoot: input.workspace, cwd: input.workspace, expectedRoot: input.workspace, hasNorma: true },
    profile: "full",
    locale: input.sample.locale,
    verifier: input.verifier,
  });
  try {
    const result = await client.callToolJson("norma_propose_change", {
      kind: "create",
      rule_id: input.sample.rule_id,
      title: input.sample.title,
      body: input.sample.body,
      rationale: input.sample.rationale,
      owner: "Fixture Bot",
      author: "Fixture Bot",
    });
    if (result.isError) {
      return summarizeSample(input.sample, [], `norma_propose_change failed: ${result.text.slice(0, 200)}`);
    }
    if (!isRecord(result.json)) {
      return summarizeSample(input.sample, [], "norma_propose_change returned a non-object JSON payload");
    }
    const warnings = parseWarnings(result.json);
    return summarizeSample(input.sample, warnings, null);
  } catch (error) {
    return summarizeSample(input.sample, [], error instanceof Error ? error.message : String(error));
  } finally {
    await client.close();
  }
}

function computeMetrics(
  samples: readonly GoldenSampleResult[],
  errors: readonly string[],
): {
  readonly warningsTotal: number;
  readonly falsePositives: number;
  readonly fpRate: number;
  readonly ambiguousFalsePositives: number;
  readonly failures: readonly string[];
} {
  const warningsTotal = samples.reduce((total, sample) => total + sample.warnings.length, 0);
  const falsePositives = samples.reduce((total, sample) => total + sample.fp_count, 0);
  const negativeWarnings = samples
    .filter((sample) => sample.kind === "negative")
    .reduce((total, sample) => total + sample.warnings.length, 0);
  const fpRate = warningsTotal === 0 ? 0 : Math.round((falsePositives / warningsTotal) * 10000) / 10000;
  const failures = [...errors];
  if (negativeWarnings > 0) {
    failures.push(`ambiguous_false_positives:${String(negativeWarnings)}`);
  }
  if (fpRate > 0.1) {
    failures.push(`fp_rate_above_10_percent:${String(fpRate)}`);
  }
  return {
    warningsTotal,
    falsePositives,
    fpRate,
    ambiguousFalsePositives: negativeWarnings,
    failures,
  };
}

function buildGoldenResult(input: {
  readonly started: number;
  readonly samples: readonly GoldenSampleResult[];
  readonly template: ResolvedFixture;
}): GoldenRunResult {
  const errors = input.samples
    .filter((sample) => sample.error !== null)
    .map((sample) => `sample_error:${sample.id}:${sample.error ?? ""}`);
  const metrics = computeMetrics(input.samples, errors);
  const missingTotal = input.samples.reduce((total, sample) => total + sample.missing_expected.length, 0);
  return {
    block: "proposal-language",
    mode: "golden_only",
    samples_total: input.samples.length,
    samples: input.samples,
    warnings_totales: metrics.warningsTotal,
    falsos_positivos: metrics.falsePositives,
    fp_rate: metrics.fpRate,
    ambiguous_false_positives: metrics.ambiguousFalsePositives,
    missing_expected_total: missingTotal,
    gate: { pass: metrics.failures.length === 0, failures: metrics.failures },
    counts: {
      samples: input.samples.length,
      warnings: metrics.warningsTotal,
      false_positives: metrics.falsePositives,
      ambiguous_false_positives: metrics.ambiguousFalsePositives,
      missing_expected: missingTotal,
    },
    fixture_resolved: [
      {
        fixture_id: input.template.fixture_id,
        role: "golden-template",
        state: input.template.state,
        initial_state_sha256: input.template.initial_state_sha256,
      },
    ],
    limitations: [
      "golden_only mode measures detector precision only; evidence_eligible is false and it does not replace the model-based proposal-language evidence.",
      "Golden samples are frozen and were not used to calibrate the detector.",
    ],
    duration_ms: Math.round((performance.now() - input.started) * 100) / 100,
  };
}

export async function runGoldenOnly(input: GoldenRunInput): Promise<GoldenRunResult> {
  const started = performance.now();
  const tmpRoot = input.tmpRoot ?? defaultTmpEvalRoot();
  const corpus = loadCorpusRules();
  const latency = loadLatencyRules();
  const catalogs: FixtureCatalogs = {
    corpusById: new Map(corpus.map((rule) => [rule.id, rule])),
    latencyById: new Map(latency.map((rule) => [rule.id, rule])),
  };
  const definition = loadFixtureDefinitions().find((fixture) => fixture.id === "empty-initialized");
  if (definition === undefined) {
    throw environmentError("golden_fixture_missing", "empty-initialized fixture is required for golden_only");
  }
  const template = await materializeFixture({
    fixture: definition,
    catalogs,
    binary: input.binary,
    verifier: input.verifier,
    runId: input.runId,
    purpose: "golden-template",
    tmpRoot,
  });
  try {
    const samples = await mapSequential(input.goldenSet.samples, async (sample) => {
      const workspace = join(
        tmpRoot,
        input.runId.replaceAll(/[^A-Za-z0-9._-]+/gu, "-"),
        `golden-${sample.id}-${randomSuffix()}`,
      );
      cloneResolvedFixture(template, workspace);
      try {
        return await runSample({ binary: input.binary, verifier: input.verifier, workspace, sample });
      } finally {
        removePath(workspace);
      }
    });
    return buildGoldenResult({ started, samples, template });
  } finally {
    removePath(template.workspace_root);
  }
}
