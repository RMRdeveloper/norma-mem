import { performance } from "node:perf_hooks";

import { isBenchmarkError } from "./errors.ts";
import { roundMs } from "./integrity-common.ts";
import { resolveExpectedIssues } from "./integrity-refs.ts";
import type { CaseAssertion, CaseContext, CommandRecord, IntegrityCaseResult } from "./integrity-types.ts";
import type { IntegrityCase, ResolvedFixture } from "./types.ts";

export interface CaseTrace {
  readonly commands: CommandRecord[];
  readonly mcpCalls: CommandRecord[];
  readonly assertions: CaseAssertion[];
  readonly extra: Record<string, unknown>;
}

const INTERNAL_EXTRA_KEYS = new Set([
  "actual_errors",
  "actual_errors_mcp",
  "actual_warnings",
  "actual_stats",
  "primary_before",
  "primary_after",
  "repetitions",
  "scenarios",
]);

function publicExtra(extra: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(extra).filter(([key]) => !INTERNAL_EXTRA_KEYS.has(key)));
}

export interface BuildCaseResultInput {
  readonly beforeHash: string;
  readonly finalHash: string;
  readonly leftovers: IntegrityCaseResult["leftovers"];
  readonly startedAt: number;
}

export function buildCaseResult(ctx: CaseContext, input: BuildCaseResultInput): IntegrityCaseResult {
  const { caseDef, template, extra } = ctx;
  const expectedErrors = resolveExpectedIssues(caseDef.expected.expected_errors, ctx.refs, caseDef.id);
  const expectedWarnings = resolveExpectedIssues(caseDef.expected.expected_warnings, ctx.refs, caseDef.id);
  const actualErrors = (extra["actual_errors"] as IntegrityCaseResult["actual_errors"] | undefined) ?? [];
  const actualErrorsMcp = (extra["actual_errors_mcp"] as IntegrityCaseResult["actual_errors"] | undefined) ?? [];
  const actualWarnings = (extra["actual_warnings"] as IntegrityCaseResult["actual_warnings"] | undefined) ?? [];
  const actualStats = (extra["actual_stats"] as Readonly<Record<string, number>> | null | undefined) ?? null;
  const primaryBefore = String(extra["primary_before"] ?? input.beforeHash);
  const extraPublic = publicExtra(extra);
  return {
    id: caseDef.id,
    kind: caseDef.kind,
    pass: ctx.assertions.length > 0 && ctx.assertions.every((assertion) => assertion.pass),
    interfaces: caseDef.interfaces,
    expected_errors: expectedErrors,
    actual_errors: actualErrors,
    actual_errors_mcp: actualErrorsMcp,
    expected_warnings: expectedWarnings,
    actual_warnings: actualWarnings,
    actual_stats: actualStats,
    workspace_sha256_before: primaryBefore,
    workspace_sha256_after: input.finalHash,
    workspace_unchanged: primaryBefore === input.finalHash,
    baseline_sha256: template.initial_state_sha256,
    mutations_changed_workspace:
      caseDef.mutations.length === 0 ? null : input.beforeHash !== template.initial_state_sha256,
    leftovers: input.leftovers,
    commands: ctx.commands,
    assertions: ctx.assertions,
    mcp_calls: ctx.mcpCalls,
    duration_ms: roundMs(performance.now() - input.startedAt),
    ...(extra["repetitions"] === undefined
      ? {}
      : { repetitions: extra["repetitions"] as readonly Record<string, unknown>[] }),
    ...(extra["scenarios"] === undefined
      ? {}
      : { scenarios: extra["scenarios"] as readonly Record<string, unknown>[] }),
    ...(Object.keys(extraPublic).length === 0 ? {} : { extra: extraPublic }),
  };
}

export interface ErrorCaseInput {
  readonly caseDef: IntegrityCase;
  readonly template: ResolvedFixture;
  readonly startedAt: number;
  readonly trace: CaseTrace;
  readonly primary: string | null;
  readonly error: unknown;
}

export function errorCaseResult(input: ErrorCaseInput): IntegrityCaseResult {
  const message = input.error instanceof Error ? input.error.message : String(input.error);
  const details = isBenchmarkError(input.error) ? input.error.details : null;
  const exists = input.primary !== null;
  const expectedErrors = resolveExpectedIssues(
    input.caseDef.expected.expected_errors,
    input.template.refs,
    input.caseDef.id,
  );
  const expectedWarnings = resolveExpectedIssues(
    input.caseDef.expected.expected_warnings,
    input.template.refs,
    input.caseDef.id,
  );
  return {
    id: input.caseDef.id,
    kind: input.caseDef.kind,
    pass: false,
    interfaces: input.caseDef.interfaces,
    expected_errors: expectedErrors,
    actual_errors: [],
    actual_errors_mcp: [],
    expected_warnings: expectedWarnings,
    actual_warnings: [],
    actual_stats: null,
    workspace_sha256_before: input.template.initial_state_sha256,
    workspace_sha256_after: input.template.initial_state_sha256,
    workspace_unchanged: false,
    baseline_sha256: input.template.initial_state_sha256,
    mutations_changed_workspace: null,
    leftovers: { lock: false, journal: false, tmp: [] },
    commands: input.trace.commands,
    assertions: [{ name: "case_exception", pass: false, detail: message }, ...input.trace.assertions],
    mcp_calls: input.trace.mcpCalls,
    duration_ms: roundMs(performance.now() - input.startedAt),
    error: details === null || !exists ? message : `${message} ${JSON.stringify(details)}`,
  };
}
