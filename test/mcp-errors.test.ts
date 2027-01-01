import assert from "node:assert/strict";
import test from "node:test";

import { createApprovedRule, readWorkspaceData } from "./f4-helpers.ts";
import { makeWorkspace } from "./helpers.ts";
import { assertDecisionFailures } from "./mcp-errors-decisions.ts";
import { callToolError, callToolJson, callToolText, connectMcp, type McpSession } from "./mcp-helpers.ts";

const INVALID_PROPOSAL_CASES: readonly (readonly [Readonly<Record<string, unknown>>, RegExp])[] = [
  [
    { kind: "create", rule_id: "REG-ERR-001", title: "Duplicada", owner: "Ventas", body: "No debe crearse." },
    /^Error \[conflicto_id\]: La regla REG-ERR-001 ya existe/u,
  ],
  [
    {
      kind: "create",
      rule_id: "REG-BAD-001",
      title: "Relación inválida",
      owner: "Ventas",
      body: "No debe crearse.",
      relations: [{ type: "blocks", target: "REG-ERR-001" }],
    },
    /^Error \[relacion_invalida\]: Tipo de relación no soportado: "blocks"\./u,
  ],
  [
    {
      kind: "create",
      rule_id: "REG-BAD-002",
      title: "Relación rota",
      owner: "Ventas",
      body: "No debe crearse.",
      relations: [{ type: "depends_on", target: "REG-NOPE-002" }],
    },
    /^Error \[relacion_rota\]: La regla destino no existe: REG-NOPE-002/u,
  ],
  [
    {
      kind: "create",
      rule_id: "REG-BAD-003",
      title: "Autorreferencia",
      owner: "Ventas",
      body: "No debe crearse.",
      relations: [{ type: "related_to", target: "REG-BAD-003" }],
    },
    /^Error \[relacion_autoreferencia\]:/u,
  ],
  [
    {
      kind: "create",
      rule_id: "REG-BAD-004",
      title: "Duplicada",
      owner: "Ventas",
      body: "No debe crearse.",
      relations: [
        { type: "refines", target: "REG-ERR-001" },
        { type: "refines", target: "REG-ERR-001" },
      ],
    },
    /^Error \[relacion_duplicada\]:/u,
  ],
];

async function assertInvalidProposalsLeaveWorkspaceUntouched(
  session: McpSession,
  workspace: ReturnType<typeof makeWorkspace>,
): Promise<void> {
  const before = readWorkspaceData(workspace.paths);
  await Promise.all(
    INVALID_PROPOSAL_CASES.map(async ([args, pattern]) => {
      const error = await callToolError(session, "norma_propose_change", args);
      assert.match(error, pattern);
    }),
  );
  assert.deepEqual(readWorkspaceData(workspace.paths), before);
}

async function assertSchemaValidationErrors(session: McpSession): Promise<void> {
  const searchLimit = await callToolError(session, "norma_search_rules", { query: "factura", limit: 0 });
  assert.match(searchLimit, /^Error \[validacion\]: El campo "limit"/u);
  assert.match(searchLimit, /norma_search_rules/u);
  assert.match(searchLimit, /\{"query":"descuento manual"/u);
  const contextLimit = await callToolError(session, "norma_context", { task: "factura", limit: 21 });
  assert.match(contextLimit, /^Error \[validacion\]: El campo "limit"/u);
  const rulesLimit = await callToolError(session, "norma_list_rules", { limit: 101 });
  assert.match(rulesLimit, /^Error \[validacion\]: El campo "limit"/u);
  const proposalsLimit = await callToolError(session, "norma_list_proposals", { limit: 51 });
  assert.match(proposalsLimit, /^Error \[validacion\]: El campo "limit"/u);
  const rulesStatus = await callToolError(session, "norma_list_rules", { status: "bogus" });
  assert.match(rulesStatus, /^Error \[validacion\]: El campo "status"/u);
  const missingRuleId = await callToolError(session, "norma_get_rule", {});
  assert.match(missingRuleId, /^Error \[validacion\]: El campo "rule_id"/u);
  assert.match(missingRuleId, /norma_get_rule/u);
  assert.match(missingRuleId, /\{"rule_id":"REG-FAC-001"\}/u);
  const unknownField = await callToolError(session, "norma_get_rule", {
    rule_id: "REG-ERR-001",
    id: "REG-ERR-001",
  });
  assert.match(unknownField, /^Error \[validacion\]: El campo "id"/u);
  assert.match(unknownField, /norma_get_rule/u);
  const hiddenTool = await callToolError(session, "unknown_tool", {});
  assert.match(hiddenTool, /^Error \[herramienta_no_disponible\]:/u);
  assert.match(hiddenTool, /norma_context/u);
}

test("MCP errors map to stable actionable codes without writing partial changes", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(fixture.paths, "REG-ERR-001", "Regla existente", "Contenido existente.");
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const missingRule = await callToolError(session, "norma_get_rule", { rule_id: "REG-NOPE-001" });
  assert.match(missingRule, /^Error \[regla_no_encontrada\]: Regla no encontrada: REG-NOPE-001\./u);
  assert.match(missingRule, /norma_search_rules/u);
  assert.match(missingRule, /\{"rule_id":"REG-FAC-001"\}/u);
  const missingProposal = await callToolError(session, "norma_review_proposal", { proposal_id: "P-9999" });
  assert.match(missingProposal, /^Error \[propuesta_no_encontrada\]: Propuesta no encontrada: P-9999\./u);
  assert.match(missingProposal, /norma_list_proposals/u);
  await assertInvalidProposalsLeaveWorkspaceUntouched(session, fixture);
  await assertDecisionFailures(session, fixture);
  const afterDecisions = readWorkspaceData(fixture.paths);
  await assertSchemaValidationErrors(session);
  assert.deepEqual(readWorkspaceData(fixture.paths), afterDecisions);
  assert.equal(session.stderr(), "");
});

async function assertEnglishDecisionErrors(session: McpSession): Promise<void> {
  const created = await callToolJson<{ readonly proposal_id: string }>(session, "norma_propose_change", {
    kind: "create",
    rule_id: "REG-EN-001",
    title: "English rule",
    owner: "Sales",
    body: "Manual discounts never exceed 15 %.",
  });
  assert.equal(created.proposal_id, "P-0001");
  const revision = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Perez",
    confirm: true,
  });
  assert.match(revision, /^Error \[revision_requerida\]:/u);
  assert.match(revision, /norma_review_proposal/u);
  assert.match(revision, /show the person the summary and the diff/u);
  const reviewed = await callToolJson<{ readonly review_token: string }>(session, "norma_review_proposal", {
    proposal_id: "P-0001",
  });
  const missingConfirm = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Perez",
    review_token: reviewed.review_token,
  });
  assert.match(missingConfirm, /^Error \[confirmacion_requerida\]: This operation requires explicit confirmation/u);
  assert.match(missingConfirm, /norma_approve_proposal/u);
  const invalidRelation = await callToolError(session, "norma_propose_change", {
    kind: "create",
    rule_id: "REG-EN-002",
    title: "Bad relation",
    owner: "Sales",
    body: "No write.",
    relations: [{ type: "blocks", target: "REG-EN-001" }],
  });
  assert.match(invalidRelation, /^Error \[relacion_invalida\]: Unsupported relation type: "blocks"\./u);
  assert.match(invalidRelation, /norma_propose_change/u);
}

async function assertEnglishValidationAndContext(session: McpSession): Promise<void> {
  const missingRule = await callToolError(session, "norma_get_rule", { rule_id: "REG-NOPE-001" });
  assert.match(missingRule, /^Error \[regla_no_encontrada\]: Rule not found: REG-NOPE-001\./u);
  assert.match(missingRule, /norma_search_rules/u);
  const invalidLimit = await callToolError(session, "norma_search_rules", { query: "discount", limit: 0 });
  assert.match(invalidLimit, /^Error \[validacion\]: The "limit" field/u);
  assert.match(invalidLimit, /norma_search_rules/u);
  const context = await callToolText(session, "norma_context", { task: "discount" });
  assert.match(context, /# Business context \(Norma\)/u);
  assert.equal(session.stderr(), "");
}

test("MCP errors and messages are localized in en-US", async (t) => {
  const fixture = makeWorkspace({ locale: "en-US" });
  const session = await connectMcp({ cwd: fixture.root, args: ["--lang", "en-US"] });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  await assertEnglishValidationAndContext(session);
  await assertEnglishDecisionErrors(session);
});
