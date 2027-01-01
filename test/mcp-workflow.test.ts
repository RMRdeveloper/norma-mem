import assert from "node:assert/strict";
import test from "node:test";

import type { WorkflowOutput } from "./mcp-workflow-types.ts";
import { runMcpWorkflow } from "./mcp-workflow.ts";

interface CreatedOutput {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly kind: string;
  readonly file: string;
  readonly message: string;
}

interface ReviewOutput {
  readonly proposal: {
    readonly id: string;
    readonly kind: string;
    readonly status: string;
    readonly rule_id: string;
    readonly title: string;
    readonly author: string;
    readonly created_at: string;
    readonly owner?: string;
    readonly tags?: readonly string[];
    readonly scope?: readonly string[];
    readonly source?: string;
    readonly rationale?: string;
    readonly decided_by?: string;
    readonly decided_at?: string;
    readonly decision_note?: string;
    readonly body: string;
  };
  readonly current_rule?: {
    readonly id: string;
    readonly version: number;
    readonly status: string;
    readonly body: string;
  };
  readonly diff?: string;
  readonly review_token: string;
  readonly next_steps: readonly string[];
}

interface ListOutput {
  readonly count: number;
  readonly proposals: readonly object[];
}

interface SearchOutput {
  readonly query: string;
  readonly results: readonly object[];
  readonly not_found: boolean;
  readonly message?: string;
}

function sortedKeys(value: object): readonly string[] {
  return Object.keys(value).toSorted();
}

function assertProposalShapes(outputs: Readonly<Record<string, unknown>>): void {
  const created = outputs["proposeCreate"] as CreatedOutput;
  assert.deepEqual(sortedKeys(created), ["file", "kind", "message", "proposal_id", "rule_id", "status"]);
  const pending = outputs["listPendingCreate"] as ListOutput;
  assert.deepEqual(sortedKeys(pending), ["count", "proposals"]);
  assert.deepEqual(sortedKeys(pending.proposals[0] ?? {}), [
    "author",
    "created_at",
    "kind",
    "proposal_id",
    "rule_id",
    "status",
    "title",
  ]);
  const rejected = outputs["listRejected"] as ListOutput;
  assert.deepEqual(sortedKeys(rejected.proposals[0] ?? {}), [
    "author",
    "created_at",
    "decided_by",
    "decision_note",
    "kind",
    "proposal_id",
    "rule_id",
    "status",
    "title",
  ]);
}

function assertReviewShapes(outputs: Readonly<Record<string, unknown>>): void {
  const created = outputs["reviewCreate"] as ReviewOutput;
  assert.deepEqual(sortedKeys(created), ["next_steps", "proposal", "review_token"]);
  assert.deepEqual(sortedKeys(created.proposal), [
    "author",
    "body",
    "created_at",
    "id",
    "kind",
    "owner",
    "rationale",
    "rule_id",
    "scope",
    "source",
    "status",
    "tags",
    "title",
  ]);
  const updated = outputs["reviewUpdate"] as ReviewOutput;
  assert.deepEqual(sortedKeys(updated), ["current_rule", "diff", "next_steps", "proposal", "review_token"]);
  assert.deepEqual(sortedKeys(updated.current_rule ?? {}), ["body", "id", "status", "version"]);
  const rejected = outputs["reviewRejected"] as ReviewOutput;
  assert.equal(rejected.proposal.status, "rejected");
  assert.equal(typeof rejected.proposal.decided_at, "string");
  assert.equal(rejected.proposal.decision_note, "Falta la aprobación de dirección");
  assert.equal(Object.hasOwn(rejected, "diff"), false);
  const approved = outputs["approveCreate"] as object;
  assert.deepEqual(sortedKeys(approved), [
    "file",
    "ledger_seq",
    "message",
    "proposal_id",
    "rule_id",
    "rule_version",
    "status",
  ]);
  assert.deepEqual(sortedKeys(outputs["reject"] as object), [
    "ledger_seq",
    "message",
    "proposal_id",
    "rule_id",
    "status",
  ]);
}

function assertQueryShapes(outputs: Readonly<Record<string, unknown>>): void {
  const search = outputs["searchFound"] as SearchOutput;
  assert.deepEqual(sortedKeys(search), ["not_found", "query", "results"]);
  assert.deepEqual(sortedKeys(search.results[0] ?? {}), [
    "id",
    "owner",
    "path",
    "score",
    "snippet",
    "status",
    "title",
    "version",
  ]);
  const searchNotFound = outputs["searchNotFound"] as SearchOutput;
  assert.deepEqual(sortedKeys(searchNotFound), ["message", "not_found", "query", "results"]);
  const rule = outputs["get"] as { readonly meta: object; readonly body: string; readonly path: string };
  assert.deepEqual(sortedKeys(rule), ["body", "meta", "path"]);
  assert.deepEqual(sortedKeys(rule.meta), [
    "approved_by",
    "id",
    "owner",
    "relations",
    "scope",
    "source",
    "status",
    "tags",
    "title",
    "updated_at",
    "version",
  ]);
  const rules = outputs["listRules"] as { readonly total: number; readonly rules: readonly object[] };
  assert.deepEqual(sortedKeys(rules), ["rules", "total"]);
  assert.deepEqual(sortedKeys(rules.rules[0] ?? {}), [
    "id",
    "owner",
    "scope",
    "status",
    "tags",
    "title",
    "updated_at",
    "version",
  ]);
}

function assertContractShapes(workflow: WorkflowOutput): void {
  const outputs = workflow.outputs;
  assertProposalShapes(outputs);
  assertReviewShapes(outputs);
  assertQueryShapes(outputs);
  const checked = outputs["checkFinal"] as { readonly stats: object };
  assert.deepEqual(sortedKeys(checked), ["errors", "ok", "stats", "warnings"]);
  assert.deepEqual(sortedKeys(checked.stats), [
    "active",
    "deprecated",
    "ledger_entries",
    "pending",
    "proposals",
    "rules",
  ]);
  assert.deepEqual(sortedKeys(outputs["init"] as object), [
    "agents_updated",
    "created",
    "existing",
    "locale",
    "message",
    "ok",
    "root",
  ]);
}

function assertLocalizedReviews(spanish: WorkflowOutput, english: WorkflowOutput): void {
  const esReview = spanish.outputs["reviewCreate"] as ReviewOutput;
  const enReview = english.outputs["reviewCreate"] as ReviewOutput;
  assert.match(esReview.next_steps[0] ?? "", /Muestra a la persona el resumen y el diff/u);
  assert.match(enReview.next_steps[0] ?? "", /Show the person the summary and the diff/u);
  assert.match(esReview.next_steps[2] ?? "", /confirm: true/u);
  assert.match(enReview.next_steps[2] ?? "", /confirm: true/u);
  const esUpdate = spanish.outputs["reviewUpdate"] as ReviewOutput;
  const enUpdate = english.outputs["reviewUpdate"] as ReviewOutput;
  assert.match(esUpdate.diff ?? "", /--- actual\n\+\+\+ propuesto/u);
  assert.match(enUpdate.diff ?? "", /--- current\n\+\+\+ proposed/u);
  assert.match(esUpdate.diff ?? "", /15 %/u);
  assert.match(enUpdate.diff ?? "", /25 %/u);
}

function assertLocalizedQueries(spanish: WorkflowOutput, english: WorkflowOutput): void {
  assert.match(spanish.contextFound, /^# Contexto de negocio \(Norma\)/u);
  assert.match(english.contextFound, /^# Business context \(Norma\)/u);
  assert.match(spanish.contextEmpty, /No hay reglas en la memoria para esta tarea/u);
  assert.match(english.contextEmpty, /There are no rules in memory for this task/u);
  const esEmpty = spanish.outputs["searchNotFound"] as SearchOutput;
  const enEmpty = english.outputs["searchNotFound"] as SearchOutput;
  assert.match(esEmpty.message ?? "", /No hay reglas en la memoria para esta consulta/u);
  assert.match(enEmpty.message ?? "", /There are no rules in memory for this query/u);
}

function assertLocalizedActions(spanish: WorkflowOutput, english: WorkflowOutput): void {
  const esInit = spanish.outputs["init"] as { readonly message: string };
  const enInit = english.outputs["init"] as { readonly message: string };
  assert.match(esInit.message, /^Proyecto Norma inicializado\./u);
  assert.match(enInit.message, /^Norma project initialized\./u);
  const esCreated = spanish.outputs["proposeCreate"] as CreatedOutput;
  const enCreated = english.outputs["proposeCreate"] as CreatedOutput;
  assert.match(esCreated.message, /^Propuesta creada\. No modifica las reglas canónicas\./u);
  assert.match(enCreated.message, /^Proposal created\. It does not modify canonical rules\./u);
  const esApproved = spanish.outputs["approveCreate"] as { readonly message: string };
  const enApproved = english.outputs["approveCreate"] as { readonly message: string };
  assert.match(esApproved.message, /^Regla REG-DESC-001 creada en v1/u);
  assert.match(enApproved.message, /^Rule REG-DESC-001 created at v1/u);
  const esUpdated = spanish.outputs["approveUpdate"] as { readonly message: string };
  const enUpdated = english.outputs["approveUpdate"] as { readonly message: string };
  assert.match(esUpdated.message, /actualizada a v2 y registrada en el ledger \(seq 2\)/u);
  assert.match(enUpdated.message, /updated to v2 and recorded in the ledger \(seq 2\)/u);
  const esRejected = spanish.outputs["reject"] as { readonly message: string };
  const enRejected = english.outputs["reject"] as { readonly message: string };
  assert.match(esRejected.message, /^Propuesta P-0003 rechazada y registrada en el ledger \(seq 3\)\./u);
  assert.match(enRejected.message, /^Proposal P-0003 rejected and recorded in the ledger \(seq 3\)\./u);
}

test("full MCP workflow works in es and en-US with identical JSON keys and canonical rule bytes", async () => {
  const spanish = await runMcpWorkflow("es");
  const english = await runMcpWorkflow("en-US");
  assert.deepEqual(english.shapes, spanish.shapes);
  assert.equal(english.ruleMarkdown, spanish.ruleMarkdown);
  assertContractShapes(spanish);
  assertContractShapes(english);
  assertLocalizedReviews(spanish, english);
  assertLocalizedQueries(spanish, english);
  assertLocalizedActions(spanish, english);
});
