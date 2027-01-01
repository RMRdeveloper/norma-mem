import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { approveProposal, rejectProposal } from "#core/proposals.ts";
import { parseRule, ruleToMarkdown } from "#core/rule-document.ts";
import { ERROR_CODES, VALIDATION_REASONS } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  proposeAndApprove,
  readRuleText,
  readWorkspaceData,
  sequentialDeps,
  writeLedgerText,
  writeRuleText,
} from "./f4-helpers.ts";
import { makeRule, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

const UPDATED_BODY =
  "Las facturas se emiten el último día hábil de cada mes.\n\nLos clientes anuales reciben una factura consolidada.";

test("approveProposal rejects empty or oversized actor and note fields", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-VAL-001",
    title: "Validación",
    owner: "Ventas",
    body: "Contenido.",
  });
  const before = readWorkspaceData(fixture.paths);
  const cases = [
    { by: " ", note: undefined, field: "by", reason: VALIDATION_REASONS.empty },
    { by: "x".repeat(121), note: undefined, field: "by", reason: VALIDATION_REASONS.tooLong },
    { by: "Ana Pérez", note: "x".repeat(2001), field: "decision_note", reason: VALIDATION_REASONS.tooLong },
  ] as const;
  for (const entry of cases) {
    const error = requireErr(
      approveProposal(
        fixture.paths,
        { proposalId: "P-0001", by: entry.by, ...(entry.note === undefined ? {} : { note: entry.note }) },
        sequentialDeps,
      ),
    );
    assert.equal(error.code, ERROR_CODES.validation);
    assert.equal(error.params["field"], entry.field);
    assert.equal(error.params["reason"], entry.reason);
  }
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});

test("approveProposal rejects create when the rule appears after proposing", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-RACE-001",
    title: "Regla en carrera",
    owner: "Ventas",
    body: "Contenido.",
  });
  const existing = makeRule({ id: "REG-RACE-001", title: "Regla en carrera", body: "Contenido." });
  writeRuleText(fixture.paths, "REG-RACE-001.md", ruleToMarkdown(existing));
  const before = readWorkspaceData(fixture.paths);
  const error = requireErr(approveProposal(fixture.paths, { proposalId: "P-0001", by: "Ana Pérez" }, sequentialDeps));
  assert.equal(error.code, ERROR_CODES.idConflict);
  assert.equal(error.params["id"], "REG-RACE-001");
  assert.equal(error.params["reason"], "rule_exists");
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});

test("approveProposal and rejectProposal abort without writing when the ledger is invalid", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  propose(fixture.paths, { kind: "update", ruleId: "REG-FAC-001", body: UPDATED_BODY });
  writeLedgerText(
    fixture.paths,
    `${Buffer.from(readWorkspaceData(fixture.paths).ledger, "hex").toString("utf8")}not-json\n`,
  );
  const before = readWorkspaceData(fixture.paths);
  const approveError = requireErr(
    approveProposal(fixture.paths, { proposalId: "P-0002", by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(approveError.code, ERROR_CODES.invalidLedger);
  assert.match(String(approveError.params["detail"]), /ledger_json/u);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
  const rejectError = requireErr(
    rejectProposal(fixture.paths, { proposalId: "P-0002", by: "Ana Pérez", reason: "No" }, sequentialDeps),
  );
  assert.equal(rejectError.code, ERROR_CODES.invalidLedger);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});

test("approveProposal refuses stale updates to deprecated or deleted rules without reactivating them", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-STALE-001");
  const staleUpdate = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-STALE-001",
    body: "Cambio que no debe aplicarse.",
  });
  proposeAndApprove(fixture.paths, { kind: "deprecate", ruleId: "REG-STALE-001", body: "Baja." });
  const before = readWorkspaceData(fixture.paths);
  const inactive = requireErr(
    approveProposal(fixture.paths, { proposalId: staleUpdate.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(inactive.code, ERROR_CODES.validation);
  assert.equal(inactive.params["reason"], VALIDATION_REASONS.ruleNotActive);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
  assert.equal(requireOk(parseRule(readRuleText(fixture.paths, "REG-STALE-001"))).status, "deprecated");

  createApprovedRule(fixture.paths, "REG-GONE-001");
  const orphanUpdate = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-GONE-001",
    body: "Cambio sin regla.",
  });
  rmSync(join(fixture.paths.rulesDir, "REG-GONE-001.md"));
  const afterDelete = readWorkspaceData(fixture.paths);
  const missing = requireErr(
    approveProposal(fixture.paths, { proposalId: orphanUpdate.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(missing.code, ERROR_CODES.validation);
  assert.equal(missing.params["reason"], VALIDATION_REASONS.ruleNotFound);
  assert.deepEqual(readWorkspaceData(fixture.paths), afterDelete);
});

test("approveProposal updates numbered proposals sequentially with a valid hash chain", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-BASE-001", "Base", "Contenido base.");
  proposeAndApprove(fixture.paths, {
    kind: "create",
    ruleId: "REG-FAC-001",
    title: "Facturación mensual",
    owner: "Finanzas",
    body: "Las facturas se emiten el último día hábil de cada mes.",
  });
  const update = propose(fixture.paths, { kind: "update", ruleId: "REG-FAC-001", body: UPDATED_BODY });
  assert.equal(update.id, "P-0003");
  const approved = requireOk(
    approveProposal(fixture.paths, { proposalId: update.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(approved.ledgerSeq, 3);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, true);
  assert.equal(report.stats.ledger_entries, 3);
});
