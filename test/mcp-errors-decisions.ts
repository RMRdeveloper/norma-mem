import assert from "node:assert/strict";

import { readWorkspaceData } from "./f4-helpers.ts";
import type { WorkspaceFixture } from "./helpers.ts";
import { callToolError, callToolJson, type McpSession } from "./mcp-helpers.ts";

const VALID_TOKEN = "a".repeat(64);

async function createPendingProposalForDecisions(session: McpSession): Promise<void> {
  const created = await callToolJson<{ readonly proposal_id: string }>(session, "norma_propose_change", {
    kind: "create",
    rule_id: "REG-PEND-001",
    title: "Regla pendiente",
    owner: "Ventas",
    body: "Contenido pendiente.",
  });
  assert.equal(created.proposal_id, "P-0002");
}

async function assertMissingAndBlankFailures(
  session: McpSession,
  workspace: WorkspaceFixture,
  before: ReturnType<typeof readWorkspaceData>,
): Promise<void> {
  const missingProposal = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-9999",
    approved_by: "Ana Pérez",
    review_token: VALID_TOKEN,
    confirm: true,
  });
  assert.match(missingProposal, /^Error \[propuesta_no_encontrada\]: Propuesta no encontrada: P-9999\./u);
  assert.match(missingProposal, /norma_list_proposals/u);
  const missingReject = await callToolError(session, "norma_reject_proposal", {
    proposal_id: "P-9999",
    rejected_by: "Ana Pérez",
    review_token: VALID_TOKEN,
    confirm: true,
  });
  assert.match(missingReject, /^Error \[propuesta_no_encontrada\]: Propuesta no encontrada: P-9999\./u);
  const blankApprover = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "   ",
    review_token: VALID_TOKEN,
    confirm: true,
  });
  assert.match(blankApprover, /^Error \[validacion\]:/u);
  assert.deepEqual(readWorkspaceData(workspace.paths), before);
}

async function assertReviewGateFailures(
  session: McpSession,
  workspace: WorkspaceFixture,
  before: ReturnType<typeof readWorkspaceData>,
): Promise<void> {
  const missingToken = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    confirm: true,
  });
  assert.match(missingToken, /^Error \[revision_requerida\]:/u);
  assert.match(missingToken, /norma_review_proposal/u);
  assert.match(missingToken, /\{"proposal_id":"P-0002"\}/u);
  assert.match(missingToken, /norma_approve_proposal/u);
  assert.match(missingToken, /review_token/u);
  assert.match(missingToken, /\{"proposal_id":"P-0002","approved_by":"Ana Pérez"/u);
  assert.match(missingToken, /muestra a la persona el resumen y el diff/u);
  const wrongToken = await callToolError(session, "norma_reject_proposal", {
    proposal_id: "P-0002",
    rejected_by: "Ana Pérez",
    review_token: VALID_TOKEN,
    confirm: true,
  });
  assert.match(wrongToken, /^Error \[revision_requerida\]:/u);
  assert.match(wrongToken, /norma_review_proposal/u);
  assert.match(wrongToken, /norma_reject_proposal/u);
  assert.deepEqual(readWorkspaceData(workspace.paths), before);
}

async function assertConfirmationFailure(
  session: McpSession,
  workspace: WorkspaceFixture,
  before: ReturnType<typeof readWorkspaceData>,
): Promise<string> {
  const reviewed = await callToolJson<{ readonly review_token: string }>(session, "norma_review_proposal", {
    proposal_id: "P-0002",
  });
  assert.match(reviewed.review_token, /^[0-9a-f]{64}$/u);
  const missingConfirm = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    review_token: reviewed.review_token,
  });
  assert.match(missingConfirm, /^Error \[confirmacion_requerida\]:/u);
  assert.match(missingConfirm, /norma_approve_proposal/u);
  assert.match(missingConfirm, /review_token/u);
  assert.deepEqual(readWorkspaceData(workspace.paths), before);
  return reviewed.review_token;
}

async function assertRepeatDecisionFailures(
  session: McpSession,
  workspace: WorkspaceFixture,
  reviewToken: string,
): Promise<void> {
  const approved = await callToolJson<{ readonly status: string }>(session, "norma_approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    review_token: reviewToken,
    confirm: true,
  });
  assert.equal(approved.status, "approved");
  const afterApprove = readWorkspaceData(workspace.paths);
  const approvedAgain = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    review_token: reviewToken,
    confirm: true,
  });
  assert.match(approvedAgain, /^Error \[propuesta_no_pendiente\]:/u);
  assert.match(approvedAgain, /norma_list_proposals/u);
  const rejectedAgain = await callToolError(session, "norma_reject_proposal", {
    proposal_id: "P-0002",
    rejected_by: "Ana Pérez",
    review_token: reviewToken,
    confirm: true,
  });
  assert.match(rejectedAgain, /^Error \[propuesta_no_pendiente\]:/u);
  assert.deepEqual(readWorkspaceData(workspace.paths), afterApprove);
}

export async function assertDecisionFailures(session: McpSession, workspace: WorkspaceFixture): Promise<void> {
  await createPendingProposalForDecisions(session);
  const before = readWorkspaceData(workspace.paths);
  await assertMissingAndBlankFailures(session, workspace, before);
  await assertReviewGateFailures(session, workspace, before);
  const reviewToken = await assertConfirmationFailure(session, workspace, before);
  await assertRepeatDecisionFailures(session, workspace, reviewToken);
}
