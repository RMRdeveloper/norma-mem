import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import test from "node:test";

import { APP_VERSION } from "#core/types.ts";

import { makeTempDir, makeWorkspace } from "./helpers.ts";
import { callToolError, connectMcp, listToolDefinitions, listToolNames } from "./mcp-helpers.ts";

const FULL_TOOLS = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_approve_proposal",
  "norma_reject_proposal",
  "norma_check",
] as const;

const NO_APPROVE_TOOLS = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_check",
] as const;

const READ_ONLY_TOOLS = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_check",
] as const;

function withoutDescriptions(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => withoutDescriptions(item));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "description")
        .map(([key, nested]) => [key, withoutDescriptions(nested)]),
    );
  }
  return value;
}

function assertLocalizedTools(esTools: Awaited<ReturnType<typeof listToolDefinitions>>, enTools: typeof esTools): void {
  assert.deepEqual(
    esTools.map((tool) => tool.name),
    [...FULL_TOOLS],
  );
  assert.deepEqual(
    enTools.map((tool) => tool.name),
    [...FULL_TOOLS],
  );
  assert.equal(
    esTools.some((tool) => tool.name === "norma_init_project"),
    false,
  );
  for (const [index, esTool] of esTools.entries()) {
    const enTool = enTools[index];
    assert.ok(enTool);
    assert.ok(esTool.description && esTool.description.trim().length > 0);
    assert.ok(enTool.description && enTool.description.trim().length > 0);
    assert.notEqual(esTool.description, enTool.description, esTool.name);
    assert.notEqual(esTool.title, enTool.title, esTool.name);
    assert.deepEqual(withoutDescriptions(esTool.inputSchema), withoutDescriptions(enTool.inputSchema), esTool.name);
    assert.equal(esTool.inputSchema.type, "object");
    assert.equal(esTool.inputSchema.additionalProperties, false);
  }
}

test("full profile exposes the 10 workspace tools with localized text and identical schema structure", async (t) => {
  const spanish = makeWorkspace({ locale: "es" });
  const english = makeWorkspace({ locale: "en-US" });
  const esSession = await connectMcp({ cwd: spanish.root });
  const enSession = await connectMcp({ cwd: english.root });
  t.after(async () => {
    await esSession.close();
    await enSession.close();
    spanish.cleanup();
    english.cleanup();
  });

  assert.equal(esSession.client.getServerVersion()?.name, "norma");
  assert.equal(esSession.client.getServerVersion()?.version, APP_VERSION);
  assert.match(esSession.client.getInstructions() ?? "", /memoria de lógica de negocio/u);
  assert.match(enSession.client.getInstructions() ?? "", /business logic memory/u);

  const esTools = await listToolDefinitions(esSession);
  const enTools = await listToolDefinitions(enSession);
  assertLocalizedTools(esTools, enTools);
  const esByName = new Map(esTools.map((tool) => [tool.name, tool]));
  assert.match(esByName.get("norma_approve_proposal")?.description ?? "", /Úsala cuando la persona/u);
  assert.match(esByName.get("norma_reject_proposal")?.description ?? "", /Úsala cuando la persona/u);
  assert.match(enSession.client.getInstructions() ?? "", /confirm: true/u);
  const proposeTool = esByName.get("norma_propose_change");
  assert.ok(proposeTool?.inputSchema.properties?.["relations"]);
  assert.deepEqual(proposeTool.inputSchema.required, ["kind", "rule_id"]);
  const approveTool = esByName.get("norma_approve_proposal");
  assert.ok(approveTool?.inputSchema.properties?.["confirm"]);
  assert.deepEqual(approveTool.inputSchema.required, ["proposal_id", "approved_by", "review_token", "confirm"]);
});

test("restricted profiles list only their tools and reject hidden tools", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  const noApprove = await connectMcp({ cwd: fixture.root, args: ["--no-approve"] });
  const readOnly = await connectMcp({ cwd: fixture.root, args: ["--read-only"] });
  t.after(async () => {
    await noApprove.close();
    await readOnly.close();
    fixture.cleanup();
  });

  assert.deepEqual(await listToolNames(noApprove), [...NO_APPROVE_TOOLS]);
  assert.deepEqual(await listToolNames(readOnly), [...READ_ONLY_TOOLS]);
  const hiddenApprove = await callToolError(noApprove, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    review_token: "a".repeat(64),
    confirm: true,
  });
  assert.match(hiddenApprove, /^Error \[herramienta_no_disponible\]:/u);
  assert.match(hiddenApprove, /norma_context/u);
  const hiddenInit = await callToolError(noApprove, "norma_init_project");
  assert.match(hiddenInit, /^Error \[herramienta_no_disponible\]:/u);
  const hiddenPropose = await callToolError(readOnly, "norma_propose_change", {
    kind: "create",
    rule_id: "REG-X-001",
    title: "No debe crearse",
    owner: "Ventas",
    body: "No escribe.",
  });
  assert.match(hiddenPropose, /^Error \[herramienta_no_disponible\]:/u);
  const hiddenReject = await callToolError(readOnly, "norma_reject_proposal", {
    proposal_id: "P-0001",
    rejected_by: "Ana Pérez",
    review_token: "a".repeat(64),
    confirm: true,
  });
  assert.match(hiddenReject, /^Error \[herramienta_no_disponible\]:/u);
  const unknown = await callToolError(noApprove, "does_not_exist");
  assert.match(unknown, /^Error \[herramienta_no_disponible\]:/u);
  assert.match(unknown, /norma_context/u);
  assert.equal(noApprove.stderr(), "");
  assert.equal(readOnly.stderr(), "");
});

test("restricted profiles stay restricted without a workspace and report sin_proyecto", async (t) => {
  const root = makeTempDir("norma-mcp-empty-");
  const noApprove = await connectMcp({ cwd: root, args: ["--no-approve"] });
  const readOnly = await connectMcp({ cwd: root, args: ["--read-only"] });
  t.after(async () => {
    await noApprove.close();
    await readOnly.close();
    rmSync(root, { recursive: true, force: true });
  });
  assert.deepEqual(await listToolNames(noApprove), [...NO_APPROVE_TOOLS]);
  assert.deepEqual(await listToolNames(readOnly), [...READ_ONLY_TOOLS]);
  const searchError = await callToolError(noApprove, "norma_search_rules", { query: "descuento" });
  assert.match(searchError, /^Error \[sin_proyecto\]:/u);
  const checkError = await callToolError(readOnly, "norma_check");
  assert.match(checkError, /^Error \[sin_proyecto\]:/u);
});
