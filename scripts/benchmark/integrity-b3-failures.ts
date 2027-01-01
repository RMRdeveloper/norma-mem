import { hashTree } from "./files.ts";
import { addAssertion, extractErrorCode, findLeftovers, leftoversClean } from "./integrity-common.ts";
import { cliStep, mcpCall } from "./integrity-context.ts";
import type { CaseContext } from "./integrity-types.ts";
import type { McpClient } from "./mcp-client.ts";

interface CliFailureSpec {
  readonly step: string;
  readonly args: readonly string[];
}

interface McpFailureSpec {
  readonly step: string;
  readonly tool: string;
  readonly args: Readonly<Record<string, unknown>>;
}

function cliFailureSpecs(revPid: string, existingRuleId: string): readonly CliFailureSpec[] {
  return [
    { step: "b3_cli_search", args: ["search", "facturación mensual", "--lang", "es", "--limit", "5", "--json"] },
    { step: "b3_cli_context", args: ["context", "facturación mensual", "--lang", "es", "--limit", "5", "--json"] },
    { step: "b3_cli_list", args: ["list", "--status", "all", "--json", "--lang", "es"] },
    { step: "b3_cli_show", args: ["show", existingRuleId, "--json", "--lang", "es"] },
    {
      step: "b3_cli_propose",
      args: [
        "propose",
        "--kind",
        "create",
        "--id",
        "REG-FAIL-001",
        "--title",
        "Propuesta bloqueada por memoria ilegible",
        "--owner",
        "Calidad",
        "--body",
        "Contenido de prueba fail-closed.",
        "--author",
        "Fixture Bot",
      ],
    },
    { step: "b3_cli_approve", args: ["approve", revPid, "--by", "Ana Pérez"] },
  ];
}

function mentionsAll(text: string, files: readonly string[]): boolean {
  return files.every((file) => text.includes(file));
}

async function runCliFailures(
  ctx: CaseContext,
  specs: readonly CliFailureSpec[],
  files: readonly string[],
  expectedHash: string,
): Promise<void> {
  const [first, ...rest] = specs;
  if (first === undefined) {
    return;
  }
  const result = await cliStep(ctx, { step: first.step, args: first.args });
  const pass =
    result.exitCode === 1 &&
    result.stdout === "" &&
    !result.timedOut &&
    extractErrorCode(result.stderr) === "memoria_ilegible" &&
    mentionsAll(result.stderr, files);
  addAssertion(
    ctx,
    `${first.step}_fail_closed`,
    pass,
    `exit=${String(result.exitCode)} code=${String(extractErrorCode(result.stderr))} files=${String(mentionsAll(result.stderr, files))}`,
  );
  addAssertion(ctx, `${first.step}_readonly`, hashTree(ctx.workspace).sha256 === expectedHash);
  await runCliFailures(ctx, rest, files, expectedHash);
}

export async function verifyCliFailClosed(ctx: CaseContext, files: readonly string[], revPid: string): Promise<void> {
  const existingRuleId = String(ctx.caseDef.refs?.["existing_rule_id"] ?? "REG-FAC-001");
  const expectedHash = hashTree(ctx.workspace).sha256;
  await runCliFailures(ctx, cliFailureSpecs(revPid, existingRuleId), files, expectedHash);
  addAssertion(ctx, "b3_cli_no_leftovers", leftoversClean(findLeftovers(ctx.workspace)));
}

function mcpFailureSpecs(revPid: string, existingRuleId: string): readonly McpFailureSpec[] {
  return [
    { step: "b3_mcp_context", tool: "norma_context", args: { task: "facturación mensual", limit: 5 } },
    { step: "b3_mcp_search", tool: "norma_search_rules", args: { query: "facturación mensual", limit: 5 } },
    { step: "b3_mcp_get", tool: "norma_get_rule", args: { rule_id: existingRuleId } },
    { step: "b3_mcp_list_rules", tool: "norma_list_rules", args: { status: "all", limit: 50 } },
    { step: "b3_mcp_list_proposals", tool: "norma_list_proposals", args: { status: "all", limit: 50 } },
    { step: "b3_mcp_review", tool: "norma_review_proposal", args: { proposal_id: revPid } },
    {
      step: "b3_mcp_propose",
      tool: "norma_propose_change",
      args: {
        kind: "create",
        rule_id: "REG-FAIL-002",
        title: "Propuesta bloqueada por memoria ilegible",
        owner: "Calidad",
        body: "Contenido de prueba fail-closed.",
        author: "Fixture Bot",
      },
    },
    {
      step: "b3_mcp_approve",
      tool: "norma_approve_proposal",
      args: { proposal_id: revPid, approved_by: "Ana Pérez", review_token: "a".repeat(64), confirm: true },
    },
    {
      step: "b3_mcp_reject",
      tool: "norma_reject_proposal",
      args: {
        proposal_id: revPid,
        rejected_by: "Ana Pérez",
        review_token: "a".repeat(64),
        confirm: true,
        reason: "Prueba fail-closed",
      },
    },
  ];
}

async function runMcpFailures(
  ctx: CaseContext,
  client: McpClient,
  specs: readonly McpFailureSpec[],
  files: readonly string[],
  expectedHash: string,
): Promise<void> {
  const [first, ...rest] = specs;
  if (first === undefined) {
    return;
  }
  const result = await mcpCall(ctx, client, { step: first.step, tool: first.tool, args: first.args });
  const pass =
    result.isError && extractErrorCode(result.text) === "memoria_ilegible" && mentionsAll(result.text, files);
  addAssertion(
    ctx,
    `${first.step}_fail_closed`,
    pass,
    `isError=${String(result.isError)} code=${String(extractErrorCode(result.text))} files=${String(mentionsAll(result.text, files))}`,
  );
  addAssertion(ctx, `${first.step}_readonly`, hashTree(ctx.workspace).sha256 === expectedHash);
  await runMcpFailures(ctx, client, rest, files, expectedHash);
}

export async function verifyMcpFailClosed(
  ctx: CaseContext,
  client: McpClient,
  files: readonly string[],
  revPid: string,
): Promise<void> {
  const existingRuleId = String(ctx.caseDef.refs?.["existing_rule_id"] ?? "REG-FAC-001");
  const expectedHash = hashTree(ctx.workspace).sha256;
  await runMcpFailures(ctx, client, mcpFailureSpecs(revPid, existingRuleId), files, expectedHash);
  addAssertion(ctx, "b3_mcp_no_leftovers", leftoversClean(findLeftovers(ctx.workspace)));
  addAssertion(ctx, "b3_workspace_unchanged", hashTree(ctx.workspace).sha256 === expectedHash);
}
