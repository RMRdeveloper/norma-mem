import { join } from "node:path";

import { runGuardedCli, type CliResult } from "./binary.ts";
import { environmentError } from "./errors.ts";
import { hashTree } from "./files.ts";
import {
  addAssertion,
  extractErrorCode,
  findLeftovers,
  leftoversAsExpected,
  parseCheckFromCli,
  parseCheckFromJson,
  roundMs,
  sameIssues,
  sameStats,
  sortedIssueKeys,
} from "./integrity-common.ts";
import { parseFrontmatterObject, redactValue } from "./integrity-parse.ts";
import { resolveExpectedIssues } from "./integrity-refs.ts";
import type {
  CaseContext,
  CheckView,
  CliCheckOutcome,
  CliDecisionCheck,
  CliStepRequest,
  CommandRecord,
  McpCallRequest,
  OpenMcpOptions,
  StandardCheckOptions,
} from "./integrity-types.ts";
import { McpClient, type ToolCallResult } from "./mcp-client.ts";
import type { IntegrityCase } from "./types.ts";

export function cliRecord(step: string, result: CliResult, fault?: string): CommandRecord {
  const base: CommandRecord = {
    step,
    interface: "cli",
    argv: result.argv,
    exit_code: result.exitCode,
    signal: result.signal,
    timed_out: result.timedOut,
    error_code: extractErrorCode(result.stderr),
    duration_ms: roundMs(result.durationMs),
  };
  return fault === undefined ? base : { ...base, fault };
}

export function harnessRecord(step: string, durationMs: number, errorCode: string | null = null): CommandRecord {
  return {
    step,
    interface: "harness",
    exit_code: 0,
    error_code: errorCode,
    duration_ms: roundMs(durationMs),
  };
}

export async function cliStep(ctx: CaseContext, request: CliStepRequest): Promise<CliResult> {
  const result = await runGuardedCli(
    ctx.verifier,
    ctx.binary,
    { workspaceRoot: ctx.workspace, cwd: ctx.workspace, expectedRoot: ctx.workspace, hasNorma: true },
    {
      cwd: ctx.workspace,
      args: request.args,
      ...(request.extraEnv === undefined ? {} : { extraEnv: request.extraEnv }),
      ...(request.timeoutMs === undefined ? {} : { timeoutMs: request.timeoutMs }),
    },
  );
  ctx.commands.push(cliRecord(request.step, result, request.fault));
  return result;
}

export async function cliStepIn(ctx: CaseContext, workspace: string, request: CliStepRequest): Promise<CliResult> {
  const result = await runGuardedCli(
    ctx.verifier,
    ctx.binary,
    { workspaceRoot: workspace, cwd: workspace, expectedRoot: workspace, hasNorma: true },
    {
      cwd: workspace,
      args: request.args,
      ...(request.extraEnv === undefined ? {} : { extraEnv: request.extraEnv }),
      ...(request.timeoutMs === undefined ? {} : { timeoutMs: request.timeoutMs }),
    },
  );
  ctx.commands.push(cliRecord(request.step, result, request.fault));
  return result;
}

export async function mcpCall(ctx: CaseContext, client: McpClient, request: McpCallRequest): Promise<ToolCallResult> {
  const toolResult = await client.callToolJson(request.tool, request.args);
  ctx.mcpCalls.push({
    step: request.step,
    interface: "mcp",
    tool: request.tool,
    args: redactValue(request.args),
    is_error: toolResult.isError,
    error_code: extractErrorCode(toolResult.text),
    duration_ms: roundMs(toolResult.durationMs),
  });
  return toolResult;
}

export function openMcp(ctx: CaseContext, options: OpenMcpOptions): Promise<McpClient> {
  return McpClient.start({
    binary: ctx.binary,
    guard: {
      workspaceRoot: options.workspace,
      cwd: options.workspace,
      expectedRoot: options.workspace,
      hasNorma: true,
    },
    profile: options.profile ?? "full",
    locale: options.locale ?? "es",
    verifier: ctx.verifier,
  });
}

export function compareCheckWithExpected(
  ctx: CaseContext,
  label: string,
  view: CheckView | null,
  expected: IntegrityCase["expected"],
): boolean {
  if (!addAssertion(ctx, `${label}_parsed`, view !== null)) {
    return false;
  }
  if (view === null) {
    return false;
  }
  const expectedErrors = resolveExpectedIssues(expected.expected_errors, ctx.refs, ctx.caseDef.id);
  const expectedWarnings = resolveExpectedIssues(expected.expected_warnings, ctx.refs, ctx.caseDef.id);
  const okMatch = view.ok === expected.check_ok;
  const errorsMatch = sameIssues(view.errors, expectedErrors);
  const warningsMatch = sameIssues(view.warnings, expectedWarnings);
  const statsMatch = sameStats(view.stats, expected.stats);
  addAssertion(ctx, `${label}_ok`, okMatch, `expected=${String(expected.check_ok)} actual=${String(view.ok)}`);
  addAssertion(
    ctx,
    `${label}_errors`,
    errorsMatch,
    `expected=${JSON.stringify(sortedIssueKeys(expectedErrors))} actual=${JSON.stringify(sortedIssueKeys(view.errors))}`,
  );
  addAssertion(
    ctx,
    `${label}_warnings`,
    warningsMatch,
    `expected=${JSON.stringify(sortedIssueKeys(expectedWarnings))} actual=${JSON.stringify(sortedIssueKeys(view.warnings))}`,
  );
  addAssertion(
    ctx,
    `${label}_stats`,
    statsMatch,
    `expected=${JSON.stringify(expected.stats)} actual=${JSON.stringify(view.stats)}`,
  );
  return okMatch && errorsMatch && warningsMatch && statsMatch;
}

interface McpCheckOutcome {
  readonly view: CheckView | null;
  readonly hashAfter: string;
}

async function verifyCheckViaMcp(
  ctx: CaseContext,
  workspace: string,
  expected: IntegrityCase["expected"],
  label: string,
): Promise<McpCheckOutcome> {
  const client = await openMcp(ctx, { workspace });
  try {
    const result = await mcpCall(ctx, client, { step: `${label}_mcp`, tool: "norma_check", args: {} });
    addAssertion(ctx, `${label}_mcp_not_isError`, !result.isError);
    const view = parseCheckFromJson(result.json);
    compareCheckWithExpected(ctx, `${label}_mcp`, view, expected);
    return { view, hashAfter: hashTree(workspace).sha256 };
  } finally {
    await client.close();
  }
}

export async function runStandardCheck(ctx: CaseContext, options: StandardCheckOptions): Promise<CliCheckOutcome> {
  const { workspace } = ctx;
  const hashBefore = hashTree(workspace).sha256;
  const cliResult = await cliStep(ctx, { step: "check_cli", args: ["check", "--json"] });
  addAssertion(
    ctx,
    "cli_check_exit_code",
    cliResult.exitCode === options.expectedExit && cliResult.stderr === "" && !cliResult.timedOut,
    `exit=${String(cliResult.exitCode)} expected=${String(options.expectedExit)}`,
  );
  const cliView = parseCheckFromCli(cliResult);
  compareCheckWithExpected(ctx, "cli_check", cliView, options.expected);
  const hashAfterCli = hashTree(workspace).sha256;
  addAssertion(ctx, "check_cli_readonly", hashAfterCli === hashBefore);
  const mcpOutcome = await verifyCheckViaMcp(ctx, workspace, options.expected, "check");
  addAssertion(
    ctx,
    "check_mcp_readonly",
    mcpOutcome.hashAfter === hashBefore,
    `${hashBefore} -> ${mcpOutcome.hashAfter}`,
  );
  if (cliView !== null && mcpOutcome.view !== null) {
    addAssertion(ctx, "cli_mcp_check_equal", JSON.stringify(cliView) === JSON.stringify(mcpOutcome.view));
  }
  const leftovers = findLeftovers(workspace);
  addAssertion(
    ctx,
    "no_leftovers_after_check",
    leftoversAsExpected(leftovers, options.journalExpected === true),
    JSON.stringify(leftovers),
  );
  return { cliView, mcpView: mcpOutcome.view, hashBefore, hashAfter: mcpOutcome.hashAfter };
}

export function requireRef(ctx: CaseContext, key: string): string {
  const value = ctx.refs[key];
  if (value === undefined) {
    throw environmentError("integrity_missing_ref", `Missing resolved ref ${key} in case ${ctx.caseDef.id}`);
  }
  return value;
}

export function checkFailedDecision(ctx: CaseContext, check: CliDecisionCheck): boolean {
  const pass =
    check.result.exitCode === 1 &&
    check.result.stdout === "" &&
    !check.result.timedOut &&
    extractErrorCode(check.result.stderr) === check.expectedCode;
  addAssertion(
    ctx,
    check.label,
    pass,
    `exit=${String(check.result.exitCode)} code=${String(extractErrorCode(check.result.stderr))} stdout_bytes=${check.result.stdout.length}`,
  );
  return pass;
}

export function checkMcpFailedDecision(
  ctx: CaseContext,
  label: string,
  result: ToolCallResult,
  expectedCode: string,
): boolean {
  const pass = result.isError && extractErrorCode(result.text) === expectedCode;
  addAssertion(ctx, label, pass, `isError=${String(result.isError)} code=${String(extractErrorCode(result.text))}`);
  return pass;
}

export function proposalFrontmatter(workspace: string, proposalId: string): Record<string, unknown> | null {
  return parseFrontmatterObject(join(workspace, "norma", "proposals", `${proposalId}.md`));
}
