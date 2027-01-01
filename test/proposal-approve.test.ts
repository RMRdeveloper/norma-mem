import assert from "node:assert/strict";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { GENESIS_PREV_HASH, parseLedgerEntry, sha256Hex, verifyLedgerLines } from "#core/ledger.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { approveProposal } from "#core/proposals.ts";
import { parseRule, ruleToMarkdown } from "#core/rule-document.ts";
import { ERROR_CODES, VALIDATION_REASONS } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  proposeAndApprove,
  readProposalText,
  readRuleText,
  readWorkspaceData,
  sequentialDeps,
  writeRuleText,
} from "./f4-helpers.ts";
import { FIXED_NOW_ISO, FIXED_TODAY, makeRule, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

const BASE_BODY = "Las facturas se emiten el último día hábil de cada mes.";
const UPDATED_BODY =
  "Las facturas se emiten el último día hábil de cada mes.\n\nLos clientes anuales reciben una factura consolidada.";

function createRichRule(paths: Parameters<typeof createApprovedRule>[0]): void {
  createApprovedRule(paths, "REG-BASE-001", "Base", "Contenido base.");
  proposeAndApprove(paths, {
    kind: "create",
    ruleId: "REG-FAC-001",
    title: "Facturación mensual",
    owner: "Finanzas",
    tags: ["facturacion"],
    scope: ["billing"],
    source: "Política v1",
    relations: [{ type: "depends_on", target: "REG-BASE-001" }],
    body: BASE_BODY,
  });
}

function proposeDiscount(paths: Parameters<typeof propose>[0]) {
  return propose(paths, {
    kind: "create",
    ruleId: "REG-DESC-001",
    title: "Descuento máximo",
    owner: "Ventas",
    tags: ["descuentos"],
    scope: ["ventas"],
    rationale: "Documentar el límite.",
    body: "El descuento manual máximo es del 15 %.",
  });
}

test("approveProposal for create writes rule v1 with the approver and hash", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const proposal = proposeDiscount(fixture.paths);
  const result = requireOk(
    approveProposal(
      fixture.paths,
      { proposalId: proposal.id, by: "Ana Pérez", note: "Aprobada en comité" },
      sequentialDeps,
    ),
  );
  assert.equal(result.proposalId, "P-0001");
  assert.equal(result.status, "approved");
  assert.equal(result.ruleId, "REG-DESC-001");
  assert.equal(result.ruleVersion, 1);
  assert.equal(result.file, "norma/rules/REG-DESC-001.md");
  assert.equal(result.ledgerSeq, 1);
  assert.equal(result.decidedAt, FIXED_NOW_ISO);

  const ruleText = readRuleText(fixture.paths, "REG-DESC-001");
  assert.equal(result.ruleSha256, sha256Hex(ruleText));
  const rule = requireOk(parseRule(ruleText));
  assert.equal(rule.version, 1);
  assert.equal(rule.status, "active");
  assert.equal(rule.title, "Descuento máximo");
  assert.equal(rule.owner, "Ventas");
  assert.equal(rule.updated_at, FIXED_TODAY);
  assert.equal(rule.approved_by, "Ana Pérez");
  assert.deepEqual(rule.relations, []);
  assert.equal(rule.body, "El descuento manual máximo es del 15 %.");
});

test("approveProposal for create appends the ledger, marks the proposal and leaves check clean", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const before = readWorkspaceData(fixture.paths);
  const proposal = proposeDiscount(fixture.paths);
  const result = requireOk(
    approveProposal(
      fixture.paths,
      { proposalId: proposal.id, by: "Ana Pérez", note: "Aprobada en comité" },
      sequentialDeps,
    ),
  );
  const ruleText = readRuleText(fixture.paths, "REG-DESC-001");
  assert.equal(result.ruleSha256, sha256Hex(ruleText));

  const ledgerLines = readWorkspaceData(fixture.paths).ledger;
  assert.equal(verifyLedgerLines([Buffer.from(ledgerLines, "hex").toString("utf8").trim()]).ok, true);
  const entry = requireOk(parseLedgerEntry(Buffer.from(ledgerLines, "hex").toString("utf8").trim()));
  assert.equal(entry.action, "approve");
  assert.equal(entry.kind, "create");
  assert.equal(entry.rule_version, 1);
  assert.equal(entry.rule_sha256, sha256Hex(ruleText));
  assert.equal(entry.prev_hash, GENESIS_PREV_HASH);
  assert.equal(entry.note, "Aprobada en comité");

  const decided = requireOk(parseProposal(readProposalText(fixture.paths, "P-0001")));
  assert.equal(decided.status, "approved");
  assert.equal(decided.decided_by, "Ana Pérez");
  assert.equal(decided.decided_at, FIXED_NOW_ISO);
  assert.equal(decided.decision_note, "Aprobada en comité");
  assert.deepEqual(before.rules, {});
  assert.equal(before.ledger, "");

  const report = runCheck(fixture.paths);
  assert.equal(report.ok, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.deepEqual(report.stats, {
    rules: 1,
    active: 1,
    deprecated: 0,
    proposals: 1,
    pending: 0,
    ledger_entries: 1,
  });
});

test("approveProposal for update preserves omitted fields and relations", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture.paths);
  const proposal = propose(fixture.paths, { kind: "update", ruleId: "REG-FAC-001", body: UPDATED_BODY });
  const result = requireOk(
    approveProposal(fixture.paths, { proposalId: proposal.id, by: "Luis Gómez" }, sequentialDeps),
  );
  assert.equal(result.ruleVersion, 2);
  const updated = requireOk(parseRule(readRuleText(fixture.paths, "REG-FAC-001")));
  assert.equal(updated.version, 2);
  assert.equal(updated.title, "Facturación mensual");
  assert.equal(updated.owner, "Finanzas");
  assert.equal(updated.source, "Política v1");
  assert.deepEqual(updated.tags, ["facturacion"]);
  assert.deepEqual(updated.scope, ["billing"]);
  assert.deepEqual(
    updated.relations?.map((relation) => [relation.type, relation.target]),
    [["depends_on", "REG-BASE-001"]],
  );
  assert.equal(updated.body, UPDATED_BODY);
  assert.equal(updated.approved_by, "Luis Gómez");
  assert.equal(runCheck(fixture.paths).ok, true);
});

test("approveProposal for update replaces explicit fields and clears relations with an empty list", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture.paths);
  const proposal = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-FAC-001",
    title: "Facturación consolidada",
    owner: "Cobranzas",
    tags: ["facturacion", "consolidada"],
    scope: ["finance"],
    relations: [],
    source: "Política v2",
    body: UPDATED_BODY,
  });
  requireOk(approveProposal(fixture.paths, { proposalId: proposal.id, by: "Luis Gómez" }, sequentialDeps));
  const updated = requireOk(parseRule(readRuleText(fixture.paths, "REG-FAC-001")));
  assert.equal(updated.version, 2);
  assert.equal(updated.title, "Facturación consolidada");
  assert.equal(updated.owner, "Cobranzas");
  assert.deepEqual(updated.tags, ["facturacion", "consolidada"]);
  assert.deepEqual(updated.scope, ["finance"]);
  assert.deepEqual(updated.relations, []);
  assert.equal(updated.source, "Política v2");
  assert.equal(readRuleText(fixture.paths, "REG-FAC-001").includes("relations:"), false);
  assert.equal(runCheck(fixture.paths).ok, true);
});

test("approveProposal for update preserves unknown rule fields", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const original = requireOk(
    parseRule(
      `${ruleToMarkdown(makeRule({ id: "REG-EXT-001", title: "Con campo extra", body: BASE_BODY })).replace(
        "\n---\n\n",
        "\nzeta: final\n---\n\n",
      )}`,
    ),
  );
  writeRuleText(fixture.paths, "REG-EXT-001.md", ruleToMarkdown(original));
  const proposal = propose(fixture.paths, { kind: "update", ruleId: "REG-EXT-001", body: UPDATED_BODY });
  requireOk(approveProposal(fixture.paths, { proposalId: proposal.id, by: "Ana Pérez" }, sequentialDeps));
  const updated = requireOk(parseRule(readRuleText(fixture.paths, "REG-EXT-001")));
  assert.equal(updated.version, 2);
  assert.deepEqual(updated.extra, { zeta: "final" });
  assert.equal(updated.body, UPDATED_BODY);
});

test("approveProposal for deprecate keeps body and relations and increments the version", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture.paths);
  const proposal = propose(fixture.paths, {
    kind: "deprecate",
    ruleId: "REG-FAC-001",
    body: "Sustituida por la política v2.",
  });
  const result = requireOk(
    approveProposal(fixture.paths, { proposalId: proposal.id, by: "Ana Pérez", note: "Baja aprobada" }, sequentialDeps),
  );
  assert.equal(result.status, "approved");
  assert.equal(result.ruleVersion, 2);
  const deprecated = requireOk(parseRule(readRuleText(fixture.paths, "REG-FAC-001")));
  assert.equal(deprecated.status, "deprecated");
  assert.equal(deprecated.version, 2);
  assert.equal(deprecated.body, BASE_BODY);
  assert.equal(deprecated.title, "Facturación mensual");
  assert.equal(deprecated.owner, "Finanzas");
  assert.equal(deprecated.source, "Política v1");
  assert.deepEqual(
    deprecated.relations?.map((relation) => [relation.type, relation.target]),
    [["depends_on", "REG-BASE-001"]],
  );
  assert.equal(deprecated.approved_by, "Ana Pérez");
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, true);
  assert.deepEqual(report.stats, {
    rules: 2,
    active: 1,
    deprecated: 1,
    proposals: 3,
    pending: 0,
    ledger_entries: 3,
  });
});

test("approveProposal rejects missing and non-pending proposals without writing", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const nonexistent = requireErr(
    approveProposal(fixture.paths, { proposalId: "P-9999", by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(nonexistent.code, ERROR_CODES.proposalNotFound);
  assert.equal(nonexistent.params["id"], "P-9999");
  const malformed = requireErr(approveProposal(fixture.paths, { proposalId: "bad", by: "Ana Pérez" }, sequentialDeps));
  assert.equal(malformed.code, ERROR_CODES.validation);
  assert.equal(malformed.params["reason"], VALIDATION_REASONS.invalidProposalId);

  createApprovedRule(fixture.paths, "REG-FAC-001");
  const before = readWorkspaceData(fixture.paths);
  const repeated = requireErr(
    approveProposal(fixture.paths, { proposalId: "P-0001", by: "Otra Persona" }, sequentialDeps),
  );
  assert.equal(repeated.code, ERROR_CODES.proposalNotPending);
  assert.equal(repeated.params["id"], "P-0001");
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});
