import assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import { join } from "node:path";

import type { Locale } from "#i18n/types.ts";

import { createApprovedRule, readWorkspaceData, type WorkspaceData } from "./f4-helpers.ts";
import type { WorkspaceFixture } from "./helpers.ts";
import { callToolError, callToolJson, type McpSession } from "./mcp-helpers.ts";

interface GateRejectInput {
  readonly session: McpSession;
  readonly workspace: WorkspaceFixture;
  readonly args: Readonly<Record<string, unknown>>;
  readonly toolName: string;
  readonly before: WorkspaceData;
  readonly locale: Locale;
}

async function createUpdateProposal(session: McpSession): Promise<string> {
  const created = await callToolJson<{ readonly proposal_id: string }>(session, "norma_propose_change", {
    kind: "update",
    rule_id: "REG-CON-001",
    body: "Contenido actualizado.",
    rationale: "Cambio de control.",
  });
  assert.equal(created.proposal_id, "P-0002");
  return created.proposal_id;
}

function changeProposalMarkdown(root: string, proposalId: string): void {
  appendFileSync(join(root, "norma", "proposals", `${proposalId}.md`), "\nCambio posterior no revisado.\n", "utf8");
}

function changeRuleMarkdown(root: string, ruleId: string): void {
  appendFileSync(join(root, "norma", "rules", `${ruleId}.md`), "\nEdición manual posterior.\n", "utf8");
}

async function reviewTokenFor(session: McpSession, proposalId: string): Promise<string> {
  const reviewed = await callToolJson<{ readonly review_token: string }>(session, "norma_review_proposal", {
    proposal_id: proposalId,
  });
  assert.match(reviewed.review_token, /^[0-9a-f]{64}$/u);
  return reviewed.review_token;
}

function assertRevisionMessage(message: string, args: GateRejectInput): void {
  const summary =
    args.locale === "es" ? "muestra a la persona el resumen y el diff" : "show the person the summary and the diff";
  const proposalId = String(args.args["proposal_id"] ?? "P-0001");
  assert.match(message, /^Error \[revision_requerida\]:/u, args.toolName);
  assert.match(message, /norma_review_proposal/u, args.toolName);
  assert.ok(message.includes(`{"proposal_id":"${proposalId}"}`), message);
  assert.ok(message.includes(args.toolName), message);
  assert.match(message, /review_token/u, args.toolName);
  assert.match(message, /confirm: true/u, args.toolName);
  assert.ok(message.includes(summary), message);
}

async function assertGateRejects(args: GateRejectInput): Promise<void> {
  const message = await callToolError(args.session, args.toolName, args.args);
  assertRevisionMessage(message, args);
  assert.deepEqual(readWorkspaceData(args.workspace.paths), args.before);
}

async function assertApprovalAndRejectGated(
  session: McpSession,
  workspace: WorkspaceFixture,
  locale: Locale,
  token: string,
): Promise<void> {
  const before = readWorkspaceData(workspace.paths);
  await assertGateRejects({
    session,
    workspace,
    locale,
    before,
    toolName: "norma_approve_proposal",
    args: { proposal_id: "P-0002", approved_by: "Ana Pérez", review_token: token, confirm: true },
  });
  await assertGateRejects({
    session,
    workspace,
    locale,
    before,
    toolName: "norma_reject_proposal",
    args: { proposal_id: "P-0002", rejected_by: "Ana Pérez", review_token: token, confirm: true },
  });
}

export async function runReviewTokenGateScenario(
  locale: Locale,
  workspace: WorkspaceFixture,
  session: McpSession,
): Promise<void> {
  createApprovedRule(workspace.paths, "REG-CON-001", "Regla de control", "Contenido original.");
  const proposalId = await createUpdateProposal(session);
  const beforeMissing = readWorkspaceData(workspace.paths);
  await assertGateRejects({
    session,
    workspace,
    locale,
    before: beforeMissing,
    toolName: "norma_approve_proposal",
    args: { proposal_id: proposalId, approved_by: "Ana Pérez", confirm: true },
  });
  const firstToken = await reviewTokenFor(session, proposalId);
  assert.equal(await reviewTokenFor(session, proposalId), firstToken);
  changeProposalMarkdown(workspace.root, proposalId);
  await assertApprovalAndRejectGated(session, workspace, locale, firstToken);
  const secondToken = await reviewTokenFor(session, proposalId);
  assert.notEqual(secondToken, firstToken);
  changeRuleMarkdown(workspace.root, "REG-CON-001");
  await assertApprovalAndRejectGated(session, workspace, locale, secondToken);
}
