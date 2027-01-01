import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { callToolError, callToolJson, callToolText, jsonShape } from "./mcp-helpers.ts";
import type {
  ApproveResult,
  CheckResult,
  ProposalCreated,
  ProposalList,
  RejectResult,
  ReviewResult,
  SearchResult,
  WorkflowState,
} from "./mcp-workflow-types.ts";

const FIRST_BODY = "El descuento manual máximo por pedido es del 15 % sobre el subtotal.";
const UPDATED_BODY =
  "El descuento manual máximo por pedido es del 25 % en campañas autorizadas.\n\nEl resto de pedidos mantiene el 15 %.";
const REJECT_REASON = "Falta la aprobación de dirección";

export async function recordJson<T>(
  state: WorkflowState,
  key: string,
  name: string,
  args: Readonly<Record<string, unknown>> = {},
): Promise<T> {
  const value = await callToolJson<T>(state.session, name, args);
  state.recorder.outputs[key] = value;
  state.recorder.shapes[key] = jsonShape(value);
  return value;
}

function workspaceFile(state: WorkflowState, ...segments: readonly string[]): string {
  return join(state.root, "norma", ...segments);
}

export async function createFirstProposal(state: WorkflowState): Promise<void> {
  const created = await recordJson<ProposalCreated>(state, "proposeCreate", "propose_change", {
    kind: "create",
    rule_id: "REG-DESC-001",
    title: "Descuento máximo por pedido",
    owner: "Ventas",
    tags: ["descuentos", "ventas"],
    scope: ["ventas"],
    source: "Política v1",
    rationale: "Límite comercial",
    author: "Ana Pérez",
    body: FIRST_BODY,
  });
  assert.equal(created.proposal_id, "P-0001");
  assert.equal(created.status, "pending");
  assert.equal(created.kind, "create");
  assert.equal(created.rule_id, "REG-DESC-001");
  assert.equal(created.file, "norma/proposals/P-0001.md");
  assert.deepEqual(readdirSync(workspaceFile(state, "rules")), []);
  assert.equal(readFileSync(workspaceFile(state, "ledger.jsonl"), "utf8"), "");

  const listed = await recordJson<ProposalList>(state, "listPendingCreate", "list_proposals");
  assert.equal(listed.count, 1);
  assert.equal(listed.proposals[0]?.proposal_id, "P-0001");
  assert.equal(Object.hasOwn(listed.proposals[0] ?? {}, "decided_by"), false);
  const reviewed = await recordJson<ReviewResult>(state, "reviewCreate", "review_proposal", {
    proposal_id: "P-0001",
  });
  assert.equal(reviewed.proposal.kind, "create");
  assert.equal(reviewed.proposal.body, FIRST_BODY);
  assert.equal(Object.hasOwn(reviewed, "diff"), false);
  assert.equal(Object.hasOwn(reviewed, "current_rule"), false);
  assert.equal(reviewed.next_steps.length, 3);
}

export async function inspectBeforeApproval(
  state: WorkflowState,
): Promise<{ contextEmpty: string; searchEmpty: SearchResult }> {
  const contextEmpty = await callToolText(state.session, "context", { task: "descuento máximo por pedido" });
  const searchEmpty = await recordJson<SearchResult>(state, "searchNotFound", "search", { query: "descuento" });
  assert.equal(searchEmpty.results.length, 0);
  assert.equal(searchEmpty.not_found, true);
  assert.equal(typeof searchEmpty.message, "string");
  assert.deepEqual(readdirSync(workspaceFile(state, "rules")), []);
  assert.equal(readFileSync(workspaceFile(state, "ledger.jsonl"), "utf8"), "");
  return { contextEmpty, searchEmpty };
}

async function assertConfirmationRequiredForApprove(state: WorkflowState): Promise<void> {
  const absent = await callToolError(state.session, "approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
  });
  assert.match(absent, /^Error \[confirmacion_requerida\]:/u);
  const rejected = await callToolError(state.session, "approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    confirm: false,
  });
  assert.match(rejected, /^Error \[confirmacion_requerida\]:/u);
}

export async function approveFirstProposal(state: WorkflowState): Promise<void> {
  await assertConfirmationRequiredForApprove(state);
  assert.deepEqual(readdirSync(workspaceFile(state, "rules")), []);
  assert.equal(readFileSync(workspaceFile(state, "ledger.jsonl"), "utf8"), "");
  const approved = await recordJson<ApproveResult>(state, "approveCreate", "approve_proposal", {
    proposal_id: "P-0001",
    approved_by: "Ana Pérez",
    confirm: true,
    note: "Revisada",
  });
  assert.equal(approved.proposal_id, "P-0001");
  assert.equal(approved.status, "approved");
  assert.equal(approved.rule_id, "REG-DESC-001");
  assert.equal(approved.rule_version, 1);
  assert.equal(approved.file, "norma/rules/REG-DESC-001.md");
  assert.equal(approved.ledger_seq, 1);
  assert.equal(existsSync(workspaceFile(state, "rules", "REG-DESC-001.md")), true);
  assert.equal(readFileSync(workspaceFile(state, "ledger.jsonl"), "utf8").trim().split("\n").length, 1);
}

interface RuleDetail {
  readonly meta: Record<string, unknown>;
  readonly body: string;
  readonly path: string;
}

export async function inspectApprovedRule(state: WorkflowState): Promise<{ contextFound: string }> {
  const contextFound = await callToolText(state.session, "context", { task: "descuento máximo por pedido" });
  const search = await recordJson<SearchResult>(state, "searchFound", "search", { query: "descuento máximo" });
  assert.equal(search.not_found, false);
  assert.equal(search.results[0]?.id, "REG-DESC-001");
  assert.equal(search.results[0]?.version, 1);
  const rule = await recordJson<RuleDetail>(state, "get", "get", { id: "REG-DESC-001" });
  assert.equal(rule.meta["id"], "REG-DESC-001");
  assert.equal(rule.meta["title"], "Descuento máximo por pedido");
  assert.equal(rule.meta["status"], "active");
  assert.equal(rule.meta["version"], 1);
  assert.equal(rule.meta["owner"], "Ventas");
  assert.deepEqual(rule.meta["tags"], ["descuentos", "ventas"]);
  assert.deepEqual(rule.meta["scope"], ["ventas"]);
  assert.deepEqual(rule.meta["relations"], []);
  assert.equal(rule.meta["source"], "Política v1");
  assert.equal(rule.meta["approved_by"], "Ana Pérez");
  assert.equal(rule.body, FIRST_BODY);
  assert.equal(rule.path, "norma/rules/REG-DESC-001.md");
  const listed = await recordJson<{ readonly total: number; readonly rules: readonly { readonly id: string }[] }>(
    state,
    "listRules",
    "list_rules",
  );
  assert.equal(listed.total, 1);
  assert.equal(listed.rules[0]?.id, "REG-DESC-001");
  const checked = await recordJson<CheckResult>(state, "checkAfterApprove", "check");
  assert.equal(checked.ok, true);
  assert.deepEqual(checked.errors, []);
  assert.deepEqual(checked.warnings, []);
  assert.deepEqual(checked.stats, {
    rules: 1,
    active: 1,
    deprecated: 0,
    proposals: 1,
    pending: 0,
    ledger_entries: 1,
  });
  return { contextFound };
}

export async function updateRule(state: WorkflowState): Promise<void> {
  const proposed = await recordJson<ProposalCreated>(state, "proposeUpdate", "propose_change", {
    kind: "update",
    rule_id: "REG-DESC-001",
    body: UPDATED_BODY,
    rationale: "Campañas autorizadas",
  });
  assert.equal(proposed.proposal_id, "P-0002");
  assert.equal(proposed.kind, "update");
  const reviewed = await recordJson<ReviewResult>(state, "reviewUpdate", "review_proposal", {
    proposal_id: "P-0002",
  });
  assert.equal(reviewed.proposal.kind, "update");
  assert.equal(reviewed.proposal.body, UPDATED_BODY);
  assert.equal(reviewed.current_rule?.id, "REG-DESC-001");
  assert.equal(reviewed.current_rule?.version, 1);
  assert.equal(reviewed.current_rule?.status, "active");
  assert.equal(reviewed.current_rule?.body, FIRST_BODY);
  assert.equal(typeof reviewed.diff, "string");
  assert.equal(reviewed.next_steps.length, 3);
  const approved = await recordJson<ApproveResult>(state, "approveUpdate", "approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    confirm: true,
  });
  assert.equal(approved.rule_version, 2);
  assert.equal(approved.ledger_seq, 2);
  const rule = await recordJson<{ readonly meta: Record<string, unknown>; readonly body: string }>(
    state,
    "getUpdated",
    "get",
    { id: "REG-DESC-001" },
  );
  assert.equal(rule.meta["version"], 2);
  assert.equal(rule.meta["title"], "Descuento máximo por pedido");
  assert.deepEqual(rule.meta["tags"], ["descuentos", "ventas"]);
  assert.equal(rule.body, UPDATED_BODY);
}

async function assertConfirmationRequiredForReject(state: WorkflowState): Promise<void> {
  const absent = await callToolError(state.session, "reject_proposal", {
    proposal_id: "P-0003",
    rejected_by: "Ana Pérez",
  });
  assert.match(absent, /^Error \[confirmacion_requerida\]:/u);
  const falseConfirm = await callToolError(state.session, "reject_proposal", {
    proposal_id: "P-0003",
    rejected_by: "Ana Pérez",
    confirm: false,
  });
  assert.match(falseConfirm, /^Error \[confirmacion_requerida\]:/u);
}

export async function rejectSecondRule(state: WorkflowState): Promise<void> {
  const proposed = await recordJson<ProposalCreated>(state, "proposeRejected", "propose_change", {
    kind: "create",
    rule_id: "REG-FAC-001",
    title: "Facturación mensual",
    owner: "Finanzas",
    body: "Las facturas se emiten el último día hábil de cada mes.",
    author: "Ana Pérez",
  });
  assert.equal(proposed.proposal_id, "P-0003");
  await assertConfirmationRequiredForReject(state);
  const rejected = await recordJson<RejectResult>(state, "reject", "reject_proposal", {
    proposal_id: "P-0003",
    rejected_by: "Ana Pérez",
    confirm: true,
    reason: REJECT_REASON,
  });
  assert.equal(rejected.proposal_id, "P-0003");
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.rule_id, "REG-FAC-001");
  assert.equal(rejected.ledger_seq, 3);
  assert.equal(existsSync(workspaceFile(state, "rules", "REG-FAC-001.md")), false);
  assert.equal(readFileSync(workspaceFile(state, "ledger.jsonl"), "utf8").trim().split("\n").length, 3);
}

export async function inspectRejectedAndFinish(state: WorkflowState): Promise<void> {
  const reviewed = await recordJson<ReviewResult>(state, "reviewRejected", "review_proposal", {
    proposal_id: "P-0003",
  });
  assert.equal(reviewed.proposal.status, "rejected");
  assert.equal(reviewed.proposal.decided_by, "Ana Pérez");
  assert.equal(reviewed.proposal.decision_note, REJECT_REASON);
  assert.equal(Object.hasOwn(reviewed, "diff"), false);
  assert.equal(Object.hasOwn(reviewed, "current_rule"), false);
  const rejectedList = await recordJson<ProposalList>(state, "listRejected", "list_proposals", {
    status: "rejected",
  });
  assert.equal(rejectedList.count, 1);
  assert.equal(rejectedList.proposals[0]?.decided_by, "Ana Pérez");
  assert.equal(rejectedList.proposals[0]?.decision_note, REJECT_REASON);
  const all = await recordJson<ProposalList>(state, "listAll", "list_proposals", { status: "all" });
  assert.equal(all.count, 3);
  assert.deepEqual(
    all.proposals.map((proposal) => proposal.proposal_id),
    ["P-0001", "P-0002", "P-0003"],
  );
  const pending = await recordJson<ProposalList>(state, "listPendingFinal", "list_proposals");
  assert.equal(pending.count, 0);
  const checked = await recordJson<CheckResult>(state, "checkFinal", "check");
  assert.equal(checked.ok, true);
  assert.deepEqual(checked.errors, []);
  assert.deepEqual(checked.warnings, []);
  assert.deepEqual(checked.stats, {
    rules: 1,
    active: 1,
    deprecated: 0,
    proposals: 3,
    pending: 0,
    ledger_entries: 3,
  });
}
