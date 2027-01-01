import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { detectProposalLanguageWarnings, type ProposalLanguageWarning } from "#core/proposal-language.ts";
import { parseProposal, parseRule, proposalToMarkdown } from "#core/rules.ts";
import { getMessages } from "#i18n/index.ts";
import type { Locale } from "#i18n/types.ts";

import { readWorkspaceData, type WorkspaceData } from "./f4-helpers.ts";
import { makeWorkspace, requireOk, type WorkspaceFixture } from "./helpers.ts";
import { callToolJson, connectMcp, type McpSession } from "./mcp-helpers.ts";
import {
  CLEAN_BODY,
  CLEAN_RATIONALE,
  CLEAN_TITLE,
  EXPECTED_LANGUAGE_NEXT_STEP,
  TECH_BODY,
  TECH_RATIONALE,
  TECH_TITLE,
  hasWarning,
  type CheckJson,
  type CreatedJson,
  type ReviewJson,
} from "./proposal-language-expectations.ts";

function assertTechnicalWarnings(warnings: readonly ProposalLanguageWarning[]): void {
  assert.equal(hasWarning(warnings, "technical_term", "title", "endpoint"), true);
  assert.equal(hasWarning(warnings, "http_route", "body", "POST /api/descuentos"), true);
  assert.equal(hasWarning(warnings, "url", "body", "https://ejemplo.com/especificacion"), true);
  assert.equal(hasWarning(warnings, "file_path", "body", "src/descuentos.ts"), true);
  assert.equal(hasWarning(warnings, "identifier", "body", "discountService"), true);
  assert.equal(hasWarning(warnings, "identifier", "body", "discount_limit"), true);
  assert.equal(hasWarning(warnings, "technical_term", "body", "payload"), true);
  assert.equal(hasWarning(warnings, "technical_term", "rationale", "payload"), true);
}

async function createTechnicalProposal(
  session: McpSession,
  fixture: WorkspaceFixture,
  before: WorkspaceData,
): Promise<{ readonly expectedWarnings: readonly ProposalLanguageWarning[]; readonly proposalPath: string }> {
  const created = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "create",
    rule_id: "REG-TEC-001",
    title: TECH_TITLE,
    owner: "Ventas",
    tags: ["descuentos"],
    scope: ["ventas"],
    source: "Ticket OPS-482",
    rationale: TECH_RATIONALE,
    body: TECH_BODY,
  });
  assert.deepEqual(
    { id: created.proposal_id, status: created.status, rule: created.rule_id, kind: created.kind },
    { id: "P-0001", status: "pending", rule: "REG-TEC-001", kind: "create" },
  );
  const expectedWarnings = detectProposalLanguageWarnings({
    title: TECH_TITLE,
    body: TECH_BODY,
    rationale: TECH_RATIONALE,
  });
  assert.ok(expectedWarnings.length > 0);
  assert.deepEqual(created.language_warnings, expectedWarnings);
  for (const warning of created.language_warnings ?? []) {
    assert.deepEqual(Object.keys(warning).toSorted(), ["code", "field", "term"]);
  }
  assertTechnicalWarnings(created.language_warnings ?? []);
  const proposalPath = join(fixture.paths.proposalsDir, "P-0001.md");
  const proposalText = readFileSync(proposalPath, "utf8");
  const parsedProposal = requireOk(parseProposal(proposalText));
  assert.equal(parsedProposal.title, TECH_TITLE);
  assert.equal(parsedProposal.body, TECH_BODY);
  assert.equal(parsedProposal.rationale, TECH_RATIONALE);
  assert.equal(Object.hasOwn(parsedProposal.extra, "language_warnings"), false);
  assert.equal(proposalText.includes("language_warnings"), false);
  assert.equal(proposalToMarkdown(parsedProposal), proposalText);
  const afterCreate = readWorkspaceData(fixture.paths);
  assert.deepEqual(afterCreate.rules, before.rules);
  assert.equal(afterCreate.ledger, before.ledger);
  return { expectedWarnings, proposalPath };
}

async function assertReviewKeepsFiles(
  locale: Locale,
  session: McpSession,
  fixture: WorkspaceFixture,
  expectedWarnings: readonly ProposalLanguageWarning[],
  proposalPath: string,
): Promise<string> {
  const proposalHexBeforeReview = readFileSync(proposalPath).toString("hex");
  const ledgerHexBeforeReview = readFileSync(fixture.paths.ledgerPath).toString("hex");
  const reviewed = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0001" });
  assert.deepEqual(reviewed.language_warnings, expectedWarnings);
  assert.deepEqual(reviewed.next_steps, [
    ...getMessages(locale).mcp.review.nextSteps,
    EXPECTED_LANGUAGE_NEXT_STEP[locale],
  ]);
  assert.equal(reviewed.proposal.id, "P-0001");
  assert.equal(reviewed.proposal.title, TECH_TITLE);
  assert.equal(reviewed.proposal.body, TECH_BODY);
  assert.equal(reviewed.proposal.rationale, TECH_RATIONALE);
  assert.equal(Object.hasOwn(reviewed, "diff"), false);
  assert.equal(Object.hasOwn(reviewed, "current_rule"), false);
  assert.equal(readFileSync(proposalPath).toString("hex"), proposalHexBeforeReview);
  assert.equal(readFileSync(fixture.paths.ledgerPath).toString("hex"), ledgerHexBeforeReview);
  const check = await callToolJson<CheckJson>(session, "norma_check");
  assert.equal(check.ok, true);
  assert.deepEqual(check.errors, []);
  assert.deepEqual(check.warnings, []);
  assert.equal(readFileSync(proposalPath).toString("hex"), proposalHexBeforeReview);
  assert.equal(readFileSync(fixture.paths.ledgerPath).toString("hex"), ledgerHexBeforeReview);
  assert.match(reviewed.review_token ?? "", /^[0-9a-f]{64}$/u);
  return reviewed.review_token ?? "";
}

async function assertApprovalPreservesTechnicalText(
  session: McpSession,
  fixture: WorkspaceFixture,
  reviewToken: string,
): Promise<void> {
  const approved = await callToolJson<{ readonly status: string; readonly rule_id: string }>(
    session,
    "norma_approve_proposal",
    { proposal_id: "P-0001", approved_by: "Ana Pérez", review_token: reviewToken, confirm: true },
  );
  assert.equal(approved.status, "approved");
  assert.equal(approved.rule_id, "REG-TEC-001");
  const ruleText = readFileSync(join(fixture.paths.rulesDir, "REG-TEC-001.md"), "utf8");
  const rule = requireOk(parseRule(ruleText));
  assert.equal(rule.title, TECH_TITLE);
  assert.equal(rule.body, TECH_BODY);
  assert.equal(ruleText.includes("language_warnings"), false);
  const check = await callToolJson<CheckJson>(session, "norma_check");
  assert.equal(check.ok, true);
  assert.deepEqual(check.errors, []);
  assert.deepEqual(check.warnings, []);
}

async function assertCleanProposalHasNoWarnings(locale: Locale, session: McpSession): Promise<void> {
  const clean = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "create",
    rule_id: "REG-LIMP-001",
    title: CLEAN_TITLE,
    owner: "Finanzas",
    tags: ["facturacion"],
    scope: ["ventas"],
    source: "Política comercial v2",
    rationale: CLEAN_RATIONALE,
    body: CLEAN_BODY,
  });
  assert.equal(clean.proposal_id, "P-0002");
  assert.equal(clean.status, "pending");
  assert.equal(Object.hasOwn(clean, "language_warnings"), false);
  const review = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assert.equal(Object.hasOwn(review, "language_warnings"), false);
  assert.deepEqual(review.next_steps, getMessages(locale).mcp.review.nextSteps);
  assert.equal(review.next_steps.includes(EXPECTED_LANGUAGE_NEXT_STEP[locale]), false);
}

async function runLanguageFlow(locale: Locale): Promise<void> {
  const fixture = makeWorkspace({ locale });
  const session = await connectMcp({ cwd: fixture.root });
  try {
    const before = readWorkspaceData(fixture.paths);
    const { expectedWarnings, proposalPath } = await createTechnicalProposal(session, fixture, before);
    const reviewToken = await assertReviewKeepsFiles(locale, session, fixture, expectedWarnings, proposalPath);
    await assertApprovalPreservesTechnicalText(session, fixture, reviewToken);
    await assertCleanProposalHasNoWarnings(locale, session);
  } finally {
    await session.close();
    fixture.cleanup();
  }
}

test("norma_propose_change and norma_review_proposal warn without blocking or rewriting proposals in es", async () => {
  await runLanguageFlow("es");
});

test("norma_propose_change and norma_review_proposal warn without blocking or rewriting proposals in en-US", async () => {
  await runLanguageFlow("en-US");
});
