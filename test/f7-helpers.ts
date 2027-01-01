import assert from "node:assert/strict";

import { workspacePaths } from "#core/config.ts";

import { parseJson, runNorma, type CliRunOptions } from "./cli-helpers.ts";
import { readWorkspaceData } from "./f4-helpers.ts";
import { cleanEnv, type BundleResult } from "./helpers.ts";
import { callToolText, connectMcp, type McpConnectOptions, type McpSession } from "./mcp-helpers.ts";

export interface CheckIssueJson {
  readonly code: string;
  readonly message: string;
  readonly file?: string;
}

export interface CheckReportJson {
  readonly ok: boolean;
  readonly errors: readonly CheckIssueJson[];
  readonly warnings: readonly CheckIssueJson[];
  readonly stats: Readonly<Record<string, number>>;
}

export function parseCheckReport(text: string): CheckReportJson {
  return parseJson<CheckReportJson>(text);
}

export function runCliCheckJson(
  root: string,
  options: CliRunOptions & { readonly args?: readonly string[] } = {},
): { readonly result: BundleResult; readonly report: CheckReportJson } {
  const result = runNorma(["check", "--json", ...(options.args ?? [])], {
    cwd: options.cwd ?? root,
    ...(options.env === undefined ? { env: cleanEnv() } : { env: options.env }),
    ...(options.input === undefined ? {} : { input: options.input }),
  });
  const report = parseCheckReport(result.stdout);
  assert.equal(result.status, report.ok ? 0 : 1, result.stderr);
  assert.equal(result.stderr, "");
  return { result, report };
}

export async function mcpCheckReport(session: McpSession): Promise<CheckReportJson> {
  return parseCheckReport(await callToolText(session, "norma_check"));
}

export async function withMcp<T>(options: McpConnectOptions, action: (session: McpSession) => Promise<T>): Promise<T> {
  const session = await connectMcp(options);
  try {
    return await action(session);
  } finally {
    await session.close();
  }
}

export function snapshotWorkspaceData(root: string): ReturnType<typeof readWorkspaceData> {
  return readWorkspaceData(workspacePaths(root));
}

export async function assertCheckDetects(root: string, expectedCodes: readonly string[]): Promise<void> {
  const before = snapshotWorkspaceData(root);
  const { result, report } = runCliCheckJson(root);
  assert.equal(result.status, 1);
  assert.equal(report.ok, false);
  const mcpReport = await withMcp({ cwd: root }, (session) => mcpCheckReport(session));
  assert.equal(mcpReport.ok, false);
  for (const candidate of [report, mcpReport]) {
    const codes = candidate.errors.map((issue) => issue.code);
    for (const expected of expectedCodes) {
      assert.ok(codes.includes(expected), `Expected ${expected} in [${codes.join(", ")}]`);
    }
    for (const issue of candidate.errors) {
      assert.ok(issue.message.trim().length > 0, issue.code);
    }
  }
  assert.deepEqual(snapshotWorkspaceData(root), before);
}
