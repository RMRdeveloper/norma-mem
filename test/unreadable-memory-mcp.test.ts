import assert from "node:assert/strict";
import test from "node:test";

import { createApprovedRule, propose, readWorkspaceData } from "./f4-helpers.ts";
import { makeWorkspace } from "./helpers.ts";
import { callTool, connectMcp, toolText, type ClientToolResult, type McpSession } from "./mcp-helpers.ts";
import { removeUnreadableFiles, UNREADABLE_FILES, writeUnreadableFiles } from "./unreadable-fixtures.ts";

const MCP_FAILING_CALLS: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
  ["context", { task: "contenido" }],
  ["search", { query: "contenido" }],
  ["get", { id: "REG-GOOD-001" }],
  ["list_rules", {}],
  ["list_proposals", {}],
  ["review_proposal", { proposal_id: "P-0002" }],
  ["propose_change", { kind: "create", rule_id: "REG-NEW-002", title: "Nueva", owner: "Ventas", body: "Contenido." }],
  ["approve_proposal", { proposal_id: "P-0002", approved_by: "Ana Pérez", confirm: true }],
  ["reject_proposal", { proposal_id: "P-0002", rejected_by: "Ana Pérez", reason: "No", confirm: true }],
];

function assertUnreadableTool(toolName: string, result: ClientToolResult): void {
  const text = toolText(result);
  assert.equal(result.isError, true, `${toolName}: ${text}`);
  assert.match(text, /^Error \[memoria_ilegible\]: /u, toolName);
  assert.match(text, /No se devuelven resultados parciales ni se escribe nada/u, toolName);
  assert.match(text, /ejecuta `norma check`/u, toolName);
  for (const file of UNREADABLE_FILES) {
    assert.ok(text.includes(file), `${toolName}: ${file} missing from ${text}`);
  }
}

async function assertMcpFailures(session: McpSession): Promise<void> {
  await Promise.all(
    MCP_FAILING_CALLS.map(async ([name, args]) => {
      assertUnreadableTool(name, await callTool(session, name, args));
    }),
  );
}

async function assertMcpReadsRecover(session: McpSession): Promise<void> {
  const context = await callTool(session, "context", { task: "contenido" });
  assert.equal(context.isError, false, toolText(context));
  assert.ok(toolText(context).includes("REG-GOOD-001"));
  const search = await callTool(session, "search", { query: "contenido" });
  assert.equal(search.isError, false, toolText(search));
  const searchJson = JSON.parse(toolText(search)) as {
    readonly results: readonly { readonly id: string }[];
    readonly not_found: boolean;
  };
  assert.equal(searchJson.not_found, false);
  assert.ok(searchJson.results.some((hit) => hit.id === "REG-GOOD-001"));
  const get = await callTool(session, "get", { id: "REG-GOOD-001" });
  assert.equal(get.isError, false, toolText(get));
  assert.equal((JSON.parse(toolText(get)) as { readonly meta: { readonly id: string } }).meta.id, "REG-GOOD-001");
  const listed = await callTool(session, "list_rules", {});
  assert.equal(listed.isError, false, toolText(listed));
  const listedJson = JSON.parse(toolText(listed)) as {
    readonly total: number;
    readonly rules: readonly { readonly id: string }[];
  };
  assert.equal(listedJson.total, 1);
  assert.equal(listedJson.rules[0]?.id, "REG-GOOD-001");
}

async function assertMcpDecisionRecovers(session: McpSession): Promise<void> {
  const approved = await callTool(session, "approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    confirm: true,
  });
  assert.equal(approved.isError, false, toolText(approved));
  const checked = await callTool(session, "check", {});
  assert.equal(checked.isError, false, toolText(checked));
  assert.equal((JSON.parse(toolText(checked)) as { readonly ok: boolean }).ok, true);
}

test("MCP read, proposal and decision tools fail closed with isError and recover after repair", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const { paths } = fixture;
  createApprovedRule(paths, "REG-GOOD-001", "Regla buena", "Contenido bueno de la regla.");
  propose(paths, {
    kind: "create",
    ruleId: "REG-NEW-001",
    title: "Nueva regla",
    owner: "Ventas",
    body: "Contenido nuevo.",
  });
  writeUnreadableFiles(paths);
  const before = readWorkspaceData(paths);
  await assertMcpFailures(session);
  assert.deepEqual(readWorkspaceData(paths), before);
  removeUnreadableFiles(paths);
  await assertMcpReadsRecover(session);
  await assertMcpDecisionRecovers(session);
});
