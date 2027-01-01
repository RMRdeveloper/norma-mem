import assert from "node:assert/strict";

import { callToolError } from "./mcp-helpers.ts";
import type { WorkflowState } from "./mcp-workflow-types.ts";

export async function assertReviewRequiredForApprove(state: WorkflowState): Promise<void> {
  const missingReview = await callToolError(state.session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    confirm: true,
  });
  assert.match(missingReview, /^Error \[revision_requerida\]:/u);
  assert.match(missingReview, /norma_review_proposal/u);
}

export async function assertConfirmationRequiredForApprove(state: WorkflowState, reviewToken: string): Promise<void> {
  const absent = await callToolError(state.session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    review_token: reviewToken,
  });
  assert.match(absent, /^Error \[confirmacion_requerida\]:/u);
  const rejected = await callToolError(state.session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    review_token: reviewToken,
    confirm: false,
  });
  assert.match(rejected, /^Error \[confirmacion_requerida\]:/u);
}

export async function assertConfirmationRequiredForReject(state: WorkflowState, reviewToken: string): Promise<void> {
  const absent = await callToolError(state.session, "norma_reject_proposal", {
    proposal_id: "P-0003",
    rejected_by: "Ana Pérez",
    review_token: reviewToken,
  });
  assert.match(absent, /^Error \[confirmacion_requerida\]:/u);
  const falseConfirm = await callToolError(state.session, "norma_reject_proposal", {
    proposal_id: "P-0003",
    rejected_by: "Ana Pérez",
    review_token: reviewToken,
    confirm: false,
  });
  assert.match(falseConfirm, /^Error \[confirmacion_requerida\]:/u);
}
