import assert from "node:assert/strict";
import test from "node:test";

import type { ProposalLanguageWarning } from "#core/proposal-language.ts";
import { getMessages } from "#i18n/index.ts";

import { createApprovedRule } from "./f4-helpers.ts";
import { makeWorkspace } from "./helpers.ts";
import { callToolJson, connectMcp } from "./mcp-helpers.ts";
import { EXPECTED_LANGUAGE_NEXT_STEP, type CreatedJson, type ReviewJson } from "./proposal-language-expectations.ts";

const BASE_NEXT_STEPS = getMessages("es").mcp.review.nextSteps;
const LANGUAGE_NEXT_STEPS = [...BASE_NEXT_STEPS, EXPECTED_LANGUAGE_NEXT_STEP.es];

function assertNoLanguageWarnings(value: CreatedJson | ReviewJson): void {
  assert.equal(Object.hasOwn(value, "language_warnings"), false);
}

function assertLanguageWarnings(value: CreatedJson | ReviewJson, expected: readonly ProposalLanguageWarning[]): void {
  assert.deepEqual(value.language_warnings, expected);
}

test("deprecate ignores the inherited technical title on norma_propose_change and norma_review_proposal", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(
    fixture.paths,
    "REG-DEP-001",
    "Endpoint de descuentos",
    "Las solicitudes de descuento se revisan cada mes.",
  );
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });

  const omitted = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "deprecate",
    rule_id: "REG-DEP-001",
    body: "La regla deja de aplicarse porque la política comercial cambió.",
    rationale: "Alinea la memoria con la política vigente.",
  });
  assert.equal(omitted.proposal_id, "P-0002");
  assertNoLanguageWarnings(omitted);
  const omittedReview = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assert.equal(omittedReview.proposal.title, "Endpoint de descuentos");
  assert.equal(omittedReview.proposal.body, "La regla deja de aplicarse porque la política comercial cambió.");
  assert.equal(omittedReview.proposal.rationale, "Alinea la memoria con la política vigente.");
  assertNoLanguageWarnings(omittedReview);
  assert.deepEqual(omittedReview.next_steps, BASE_NEXT_STEPS);

  const supplied = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "deprecate",
    rule_id: "REG-DEP-001",
    title: "Endpoint de facturación",
    body: "La regla deja de aplicarse tras la revisión anual.",
    rationale: "Se retira por decisión de dirección.",
  });
  assert.equal(supplied.proposal_id, "P-0003");
  assertNoLanguageWarnings(supplied);
  const suppliedReview = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0003" });
  assert.equal(suppliedReview.proposal.title, "Endpoint de descuentos");
  assertNoLanguageWarnings(suppliedReview);
  assert.deepEqual(suppliedReview.next_steps, BASE_NEXT_STEPS);
});

test("update without title ignores the inherited technical title on norma_propose_change and norma_review_proposal", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(fixture.paths, "REG-UPD-001", "Endpoint de facturación", "Las facturas se revisan cada mes.");
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });

  const created = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "update",
    rule_id: "REG-UPD-001",
    body: "Las facturas se revisan cada semana.",
    rationale: "Ajusta la frecuencia de revisión.",
  });
  assert.equal(created.proposal_id, "P-0002");
  assertNoLanguageWarnings(created);
  const reviewed = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assert.equal(reviewed.proposal.title, "Endpoint de facturación");
  assert.equal(reviewed.proposal.body, "Las facturas se revisan cada semana.");
  assert.equal(reviewed.proposal.rationale, "Ajusta la frecuencia de revisión.");
  assert.equal(typeof reviewed.diff, "string");
  assertNoLanguageWarnings(reviewed);
  assert.deepEqual(reviewed.next_steps, BASE_NEXT_STEPS);
});

test("update with an authored technical title still warns on norma_propose_change and norma_review_proposal", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(fixture.paths, "REG-UPD-002", "Reglas de cobro", "Los cobros se revisan cada mes.");
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const expected: readonly ProposalLanguageWarning[] = [{ code: "technical_term", field: "title", term: "Endpoint" }];

  const created = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "update",
    rule_id: "REG-UPD-002",
    title: "Endpoint de cobros",
    body: "Los cobros se revisan cada trimestre.",
    rationale: "Ajusta la frecuencia de revisión.",
  });
  assert.equal(created.proposal_id, "P-0002");
  assertLanguageWarnings(created, expected);
  const reviewed = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assert.equal(reviewed.proposal.title, "Endpoint de cobros");
  assertLanguageWarnings(reviewed, expected);
  assert.deepEqual(reviewed.next_steps, LANGUAGE_NEXT_STEPS);
});

test("deprecate still warns about technical terms authored in body and rationale", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(
    fixture.paths,
    "REG-DEP-002",
    "Endpoint de descuentos",
    "Las solicitudes de descuento se revisan cada mes.",
  );
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const expected: readonly ProposalLanguageWarning[] = [
    { code: "technical_term", field: "body", term: "endpoint" },
    { code: "technical_term", field: "rationale", term: "frontend" },
  ];

  const created = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "deprecate",
    rule_id: "REG-DEP-002",
    body: "El endpoint de descuentos se retira tras la revisión anual.",
    rationale: "El frontend ya no muestra el aviso.",
  });
  assert.equal(created.proposal_id, "P-0002");
  assertLanguageWarnings(created, expected);
  const reviewed = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assertLanguageWarnings(reviewed, expected);
  assert.deepEqual(reviewed.next_steps, LANGUAGE_NEXT_STEPS);
});

test("update without title still warns about technical terms authored in body and rationale", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(fixture.paths, "REG-UPD-003", "Endpoint de facturación", "Las facturas se revisan cada mes.");
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const expected: readonly ProposalLanguageWarning[] = [
    { code: "technical_term", field: "body", term: "endpoint" },
    { code: "technical_term", field: "body", term: "payload" },
    { code: "technical_term", field: "rationale", term: "frontend" },
  ];

  const created = await callToolJson<CreatedJson>(session, "norma_propose_change", {
    kind: "update",
    rule_id: "REG-UPD-003",
    body: "El endpoint de facturación valida el payload antes de emitir.",
    rationale: "El frontend necesita el cambio.",
  });
  assert.equal(created.proposal_id, "P-0002");
  assertLanguageWarnings(created, expected);
  const reviewed = await callToolJson<ReviewJson>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assertLanguageWarnings(reviewed, expected);
  assert.deepEqual(reviewed.next_steps, LANGUAGE_NEXT_STEPS);
});
