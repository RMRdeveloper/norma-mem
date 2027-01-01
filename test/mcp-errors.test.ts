import assert from "node:assert/strict";
import test from "node:test";

import { createApprovedRule, readWorkspaceData } from "./f4-helpers.ts";
import { makeWorkspace } from "./helpers.ts";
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

const VALIDATION_CASES: readonly (readonly [string, Record<string, unknown>, RegExp])[] = [
  ["search", { query: "factura", limit: 0 }, /^Error \[validacion\]:/u],
  ["context", { task: "factura", limit: 21 }, /^Error \[validacion\]:/u],
  ["list_rules", { limit: 101 }, /^Error \[validacion\]:/u],
  ["list_proposals", { limit: 51 }, /^Error \[validacion\]:/u],
  ["list_rules", { status: "bogus" }, /^Error \[validacion\]:/u],
  ["get", {}, /^Error \[validacion\]:/u],
  ["approve_proposal", { proposal_id: "P-0001", confirm: true }, /^Error \[validacion\]:/u],
  ["init_project", { locale: "fr" }, /^Error \[validacion\]:/u],
  ["unknown_tool", {}, /^Error \[herramienta_no_disponible\]:/u],
];

async function assertInvalidProposalsLeaveWorkspaceUntouched(
  session: McpSession,
  workspace: ReturnType<typeof makeWorkspace>,
): Promise<void> {
  const before = readWorkspaceData(workspace.paths);
  await Promise.all(
    INVALID_PROPOSAL_CASES.map(async ([args, pattern]) => {
      const error = await callToolError(session, "propose_change", args);
      assert.match(error, pattern);
    }),
  );
  assert.deepEqual(readWorkspaceData(workspace.paths), before);
}

async function assertInputValidationErrors(session: McpSession): Promise<void> {
  await Promise.all(
    VALIDATION_CASES.map(async ([name, args, pattern]) => {
      const error = await callToolError(session, name, args);
      assert.match(error, pattern, name);
    }),
  );
}

async function createPendingProposalForDecisions(session: McpSession): Promise<void> {
  const created = await callToolJson<{ readonly proposal_id: string }>(session, "propose_change", {
    kind: "create",
    rule_id: "REG-PEND-001",
    title: "Regla pendiente",
    owner: "Ventas",
    body: "Contenido pendiente.",
  });
  assert.equal(created.proposal_id, "P-0002");
}

async function assertPendingDecisionFailures(session: McpSession): Promise<void> {
  const errors = await Promise.all([
    callToolError(session, "approve_proposal", {
      proposal_id: "P-9999",
      approved_by: "Ana Pérez",
      confirm: true,
    }),
    callToolError(session, "reject_proposal", {
      proposal_id: "P-9999",
      rejected_by: "Ana Pérez",
      confirm: true,
    }),
    callToolError(session, "approve_proposal", {
      proposal_id: "P-0002",
      approved_by: "   ",
      confirm: true,
    }),
  ]);
  assert.match(errors[0] ?? "", /^Error \[propuesta_no_encontrada\]:/u);
  assert.match(errors[1] ?? "", /^Error \[propuesta_no_encontrada\]:/u);
  assert.match(errors[2] ?? "", /^Error \[validacion\]:/u);
}

async function assertDecidedProposalFailures(session: McpSession): Promise<void> {
  const errors = await Promise.all([
    callToolError(session, "approve_proposal", {
      proposal_id: "P-0002",
      approved_by: "Ana Pérez",
      confirm: true,
    }),
    callToolError(session, "reject_proposal", {
      proposal_id: "P-0002",
      rejected_by: "Ana Pérez",
      confirm: true,
    }),
  ]);
  assert.match(errors[0] ?? "", /^Error \[propuesta_no_pendiente\]:/u);
  assert.match(errors[1] ?? "", /^Error \[propuesta_no_pendiente\]:/u);
}

async function assertDecisionErrors(session: McpSession, workspace: ReturnType<typeof makeWorkspace>): Promise<void> {
  await createPendingProposalForDecisions(session);
  const beforeDecision = readWorkspaceData(workspace.paths);
  await assertPendingDecisionFailures(session);
  assert.deepEqual(readWorkspaceData(workspace.paths), beforeDecision);
  const approved = await callToolJson<{ readonly status: string }>(session, "approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    confirm: true,
  });
  assert.equal(approved.status, "approved");
  const afterApprove = readWorkspaceData(workspace.paths);
  await assertDecidedProposalFailures(session);
  assert.deepEqual(readWorkspaceData(workspace.paths), afterApprove);
}

test("MCP errors map to stable codes without writing partial changes", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(fixture.paths, "REG-ERR-001", "Regla existente", "Contenido existente.");
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const missingRule = await callToolError(session, "get", { id: "REG-NOPE-001" });
  assert.match(missingRule, /^Error \[regla_no_encontrada\]: Regla no encontrada: REG-NOPE-001\./u);
  const missingProposal = await callToolError(session, "review_proposal", { proposal_id: "P-9999" });
  assert.match(missingProposal, /^Error \[propuesta_no_encontrada\]: Propuesta no encontrada: P-9999\./u);
  await assertInvalidProposalsLeaveWorkspaceUntouched(session, fixture);
  await assertDecisionErrors(session, fixture);
  const afterDecisions = readWorkspaceData(fixture.paths);
  await assertInputValidationErrors(session);
  assert.deepEqual(readWorkspaceData(fixture.paths), afterDecisions);
  assert.equal(session.stderr(), "");
});

test("MCP errors and messages are localized in en-US", async (t) => {
  const fixture = makeWorkspace({ locale: "en-US" });
  const session = await connectMcp({ cwd: fixture.root, args: ["--lang", "en-US"] });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const missingRule = await callToolError(session, "get", { id: "REG-NOPE-001" });
  assert.match(missingRule, /^Error \[regla_no_encontrada\]: Rule not found: REG-NOPE-001\./u);
  const created = await callToolJson<{ readonly proposal_id: string }>(session, "propose_change", {
    kind: "create",
    rule_id: "REG-EN-001",
    title: "English rule",
    owner: "Sales",
    body: "Manual discounts never exceed 15 %.",
  });
  assert.equal(created.proposal_id, "P-0001");
  const missingConfirm = await callToolError(session, "approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
  });
  assert.match(missingConfirm, /^Error \[confirmacion_requerida\]: This operation requires explicit confirmation/u);
  const invalidRelation = await callToolError(session, "propose_change", {
    kind: "create",
    rule_id: "REG-EN-002",
    title: "Bad relation",
    owner: "Sales",
    body: "No write.",
    relations: [{ type: "blocks", target: "REG-EN-001" }],
  });
  assert.match(invalidRelation, /^Error \[relacion_invalida\]: Unsupported relation type: "blocks"\./u);
  const invalidLimit = await callToolError(session, "search", { query: "discount", limit: 0 });
  assert.match(invalidLimit, /^Error \[validacion\]: The "limit" field/u);
  const context = await callToolText(session, "context", { task: "discount" });
  assert.match(context, /# Business context \(Norma\)/u);
  assert.equal(session.stderr(), "");
});
