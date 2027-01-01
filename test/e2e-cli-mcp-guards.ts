import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReviewedProposal } from "./e2e-cli-mcp-types.ts";
import { callToolError, callToolJson, type McpSession } from "./mcp-helpers.ts";

export async function assertCreateReviewGate(session: McpSession, root: string): Promise<string> {
  const ledger = join(root, "norma", "ledger.jsonl");
  const missingReview = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    confirm: true,
  });
  assert.match(missingReview, /^Error \[revision_requerida\]:/u);
  assert.equal(readFileSync(ledger, "utf8"), "");
  const reviewed = await callToolJson<ReviewedProposal>(session, "norma_review_proposal", {
    proposal_id: "P-0001",
  });
  assert.equal(reviewed.proposal.status, "pending");
  assert.equal(reviewed.review_token.length, 64);
  const missingConfirm = await callToolError(session, "norma_approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    review_token: reviewed.review_token,
  });
  assert.match(missingConfirm, /^Error \[confirmacion_requerida\]:/u);
  assert.equal(readFileSync(ledger, "utf8"), "");
  return reviewed.review_token;
}
