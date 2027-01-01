import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { workspacePaths } from "#core/config.ts";
import { ruleToMarkdown } from "#core/rules.ts";

import { createCliWorkspace, parseJson, runNorma } from "./cli-helpers.ts";
import { createApprovedRule } from "./f4-helpers.ts";
import { assertCheckDetects, mcpCheckReport, snapshotWorkspaceData, withMcp } from "./f7-helpers.ts";
import { makeRule, makeWorkspace } from "./helpers.ts";
import { callToolError, callToolJson } from "./mcp-helpers.ts";

function rulePath(root: string, id: string): string {
  return join(workspacePaths(root).rulesDir, `${id}.md`);
}

function ledgerFilePath(root: string): string {
  return workspacePaths(root).ledgerPath;
}

function writeLedgerLines(root: string, lines: readonly string[]): void {
  writeFileSync(ledgerFilePath(root), lines.length === 0 ? "" : `${lines.join("\n")}\n`, "utf8");
}

function readLedgerLines(root: string): readonly string[] {
  return readFileSync(ledgerFilePath(root), "utf8").trimEnd().split("\n");
}

function rawRuleWithRelations(id: string, title: string, relationLines: readonly string[]): string {
  return [
    "---",
    `id: ${id}`,
    `title: ${title}`,
    "status: active",
    "version: 1",
    "owner: Ventas",
    "tags: []",
    "scope: []",
    ...relationLines,
    'updated_at: "2027-01-01"',
    "approved_by: Ana Pérez",
    "---",
    "",
    "Contenido con relaciones.",
    "",
  ].join("\n");
}

test("check detects an altered rule through CLI and MCP", async (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INT-ALTER-001");
  const path = rulePath(fixture.root, "REG-INT-ALTER-001");
  writeFileSync(path, `${readFileSync(path, "utf8")}Edición manual no aprobada.\n`, "utf8");
  await assertCheckDetects(fixture.root, ["regla_alterada"]);
});

test("check detects a reordered ledger through CLI and MCP", async (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INT-ORD-001");
  createApprovedRule(fixture.paths, "REG-INT-ORD-002");
  const lines = readLedgerLines(fixture.root);
  assert.equal(lines.length, 2);
  writeLedgerLines(fixture.root, [lines[1] ?? "", lines[0] ?? ""]);
  await assertCheckDetects(fixture.root, ["ledger_secuencia", "ledger_encadenamiento"]);
});

test("check detects a deleted ledger line through CLI and MCP", async (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INT-DEL-001");
  createApprovedRule(fixture.paths, "REG-INT-DEL-002");
  const lines = readLedgerLines(fixture.root);
  assert.equal(lines.length, 2);
  writeLedgerLines(fixture.root, [lines[1] ?? ""]);
  await assertCheckDetects(fixture.root, ["ledger_secuencia", "ledger_encadenamiento", "regla_sin_aprobacion"]);
});

test("check detects an edited ledger entry through CLI and MCP", async (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-INT-EDIT-001");
  const entry = parseJson<Record<string, unknown>>(readLedgerLines(fixture.root)[0] ?? "{}");
  writeLedgerLines(fixture.root, [JSON.stringify({ ...entry, by: "Otra Persona" })]);
  await assertCheckDetects(fixture.root, ["ledger_hash"]);
});

test("check detects a rule without approval through CLI and MCP", async (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const rule = makeRule({
    id: "REG-INT-UNAPP-001",
    title: "Regla sin aprobación",
    body: "Contenido nunca aprobado.",
  });
  writeFileSync(rulePath(fixture.root, rule.id), ruleToMarkdown(rule), "utf8");
  await assertCheckDetects(fixture.root, ["regla_sin_aprobacion"]);
});

test("check detects a stale pending proposal through CLI and MCP", async (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const proposed = runNorma(
    [
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-INT-STALE-001",
      "--title",
      "Propuesta obsoleta",
      "--owner",
      "Ventas",
      "--body",
      "Propuesta pendiente sobre una regla ya existente.",
    ],
    { cwd: fixture.root },
  );
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.match(proposed.stdout, /P-0001/u);
  const rule = makeRule({
    id: "REG-INT-STALE-001",
    title: "Regla creada fuera",
    body: "La regla ya existe antes de aprobar la propuesta.",
  });
  writeFileSync(rulePath(fixture.root, rule.id), ruleToMarkdown(rule), "utf8");
  await assertCheckDetects(fixture.root, ["propuesta_pendiente_obsoleta"]);
});

test("check detects broken, self-referencing and duplicate relations through CLI and MCP", async (t) => {
  const broken = makeWorkspace();
  const self = makeWorkspace();
  const duplicate = makeWorkspace();
  t.after(() => {
    broken.cleanup();
    self.cleanup();
    duplicate.cleanup();
  });
  const brokenRule = makeRule({
    id: "REG-INT-BROKEN-001",
    title: "Relación rota",
    body: "Depende de una regla inexistente.",
    relations: [{ type: "depends_on", target: "REG-INT-MISSING-001" }],
  });
  writeFileSync(rulePath(broken.root, brokenRule.id), ruleToMarkdown(brokenRule), "utf8");
  await assertCheckDetects(broken.root, ["relacion_rota"]);

  const selfMarkdown = rawRuleWithRelations("REG-INT-SELF-001", "Autorreferencia", [
    "relations:",
    "  - type: related_to",
    "    target: REG-INT-SELF-001",
  ]);
  writeFileSync(rulePath(self.root, "REG-INT-SELF-001"), selfMarkdown, "utf8");
  await assertCheckDetects(self.root, ["relacion_autoreferencia"]);

  const duplicateMarkdown = rawRuleWithRelations("REG-INT-DUP-001", "Relación duplicada", [
    "relations:",
    "  - type: refines",
    "    target: REG-INT-OTHER-001",
    "  - type: refines",
    "    target: REG-INT-OTHER-001",
  ]);
  writeFileSync(rulePath(duplicate.root, "REG-INT-DUP-001"), duplicateMarkdown, "utf8");
  await assertCheckDetects(duplicate.root, ["relacion_duplicada"]);
});

test("approving a proposal twice through CLI is rejected without a second effect", (t) => {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  const proposed = runNorma(
    [
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-INT-TWICE-CLI-001",
      "--title",
      "Aprobación doble CLI",
      "--owner",
      "Ventas",
      "--body",
      "Solo debe aprobarse una vez.",
    ],
    { cwd: fixture.root },
  );
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.match(proposed.stdout, /P-0001/u);
  const first = runNorma(["approve", "P-0001", "--by", "Ana Pérez"], { cwd: fixture.root });
  assert.equal(first.status, 0, first.stderr);
  const before = snapshotWorkspaceData(fixture.root);
  const second = runNorma(["approve", "P-0001", "--by", "Otra Persona"], { cwd: fixture.root });
  assert.equal(second.status, 1);
  assert.equal(second.stdout, "");
  assert.match(second.stderr, /^Error \[propuesta_no_pendiente\]:/u);
  assert.deepEqual(snapshotWorkspaceData(fixture.root), before);
  assert.equal(readLedgerLines(fixture.root).length, 1);
  const checked = runNorma(["check", "--json"], { cwd: fixture.root });
  assert.equal(checked.status, 0, checked.stderr);
  const report = parseJson<{ readonly ok: boolean; readonly stats: Readonly<Record<string, number>> }>(checked.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.stats["ledger_entries"], 1);
});

test("approving a proposal twice through MCP is rejected without a second effect", async (t) => {
  const fixture = createCliWorkspace("en-US");
  t.after(fixture.cleanup);
  await withMcp({ cwd: fixture.root }, async (session) => {
    const created = await callToolJson<{ readonly proposal_id: string }>(session, "norma_propose_change", {
      kind: "create",
      rule_id: "REG-INT-TWICE-MCP-001",
      title: "Double approval MCP",
      owner: "Sales",
      body: "It must be approved only once.",
    });
    assert.equal(created.proposal_id, "P-0001");
    const reviewed = await callToolJson<{ readonly review_token: string }>(session, "norma_review_proposal", {
      proposal_id: "P-0001",
    });
    const first = await callToolJson<{ readonly ledger_seq: number }>(session, "norma_approve_proposal", {
      proposal_id: "P-0001",
      approved_by: "Ana Pérez",
      review_token: reviewed.review_token,
      confirm: true,
    });
    assert.equal(first.ledger_seq, 1);
    const before = snapshotWorkspaceData(fixture.root);
    const second = await callToolError(session, "norma_approve_proposal", {
      proposal_id: "P-0001",
      approved_by: "Otra Persona",
      review_token: reviewed.review_token,
      confirm: true,
    });
    assert.match(second, /^Error \[propuesta_no_pendiente\]:/u);
    assert.deepEqual(snapshotWorkspaceData(fixture.root), before);
    assert.equal(readLedgerLines(fixture.root).length, 1);
    const report = await mcpCheckReport(session);
    assert.equal(report.ok, true);
    assert.equal(report.stats["ledger_entries"], 1);
  });
});
