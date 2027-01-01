import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { serializeFrontmatter } from "#core/frontmatter.ts";
import { GENESIS_PREV_HASH, buildLedgerEntry, serializeLedgerEntry, sha256Hex } from "#core/ledger.ts";
import { CHECK_REASONS } from "#core/reasons.ts";
import { ISSUE_CODES, type IssueCode } from "#core/types.ts";

import { createApprovedRule, readRuleText, writeLedgerText, writeRuleText } from "./f4-helpers.ts";
import { FIXED_NOW_ISO, makeWorkspace, requireOk, seedProposal, seedRule } from "./helpers.ts";

function codes(report: { readonly errors: readonly { readonly code: IssueCode }[] }): readonly IssueCode[] {
  return report.errors.map((issue) => issue.code);
}

function ledgerText(paths: Parameters<typeof runCheck>[0]): string {
  return readFileSync(paths.ledgerPath, "utf8");
}

function rejectedProposalMarkdown(id: string, ruleId: string): string {
  return serializeFrontmatter(
    {
      id,
      kind: "create",
      status: "rejected",
      rule_id: ruleId,
      title: "Propuesta rechazada",
      author: "tester",
      created_at: FIXED_NOW_ISO,
      owner: "Ventas",
      decided_by: "Ana Pérez",
      decided_at: FIXED_NOW_ISO,
      decision_note: "Motivo.",
    },
    "Contenido.",
  );
}

test("check reports regla_sin_aprobacion for a rule with no approve entry", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  seedRule(
    fixture.paths,
    serializeFrontmatter(
      {
        id: "REG-FAC-001",
        title: "Facturación",
        status: "active",
        version: 1,
        owner: "Finanzas",
        tags: [],
        scope: [],
        updated_at: "2027-01-01",
        approved_by: "Ana Pérez",
      },
      "Cuerpo válido.",
    ),
  );
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.ruleWithoutApproval]);
  assert.equal(report.errors[0]?.file, "norma/rules/REG-FAC-001.md");
  assert.equal(report.errors[0]?.params["id"], "REG-FAC-001");
});

test("check reports regla_alterada when a rule file is edited after approval", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const before = readRuleText(fixture.paths, "REG-FAC-001");
  const altered = `${before}\nEdición manual no aprobada.\n`;
  writeRuleText(fixture.paths, "REG-FAC-001.md", altered);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.alteredRule]);
  assert.equal(report.errors[0]?.file, "norma/rules/REG-FAC-001.md");
  assert.equal(report.errors[0]?.params["id"], "REG-FAC-001");
  assert.equal(report.errors[0]?.params["expected"], sha256Hex(before));
  assert.equal(report.errors[0]?.params["actual"], sha256Hex(altered));
});

test("check reports regla_ausente when the ledger approves a rule that no longer exists", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  rmSync(join(fixture.paths.rulesDir, "REG-FAC-001.md"));
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.missingRule]);
  assert.equal(report.errors[0]?.file, "norma/ledger.jsonl");
  assert.equal(report.errors[0]?.params["id"], "REG-FAC-001");
  assert.equal(report.errors[0]?.params["seq"], 1);
  assert.equal(report.errors[0]?.line, 1);
});

test("check reports ledger_json for invalid JSON lines and non-object lines", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const cases = [
    { content: "not-json\n", reason: CHECK_REASONS.invalidJson },
    { content: "[]\n", reason: CHECK_REASONS.invalidShape },
  ] as const;
  for (const ledgerCase of cases) {
    writeLedgerText(fixture.paths, ledgerCase.content);
    const report = runCheck(fixture.paths);
    assert.equal(report.ok, false);
    assert.deepEqual(codes(report), [ISSUE_CODES.ledgerJson]);
    assert.equal(report.errors[0]?.file, "norma/ledger.jsonl");
    assert.equal(report.errors[0]?.params["line"], 1);
    assert.equal(report.errors[0]?.params["reason"], ledgerCase.reason);
    assert.equal(report.errors[0]?.line, 1);
    assert.equal(report.stats.ledger_entries, 0);
  }
});

test("check reports ledger_campos for missing or unexpected ledger entry fields", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  writeLedgerText(fixture.paths, '{"seq":1}\n');
  const missing = runCheck(fixture.paths);
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.length > 0);
  assert.equal(
    missing.errors.every((issue) => issue.code === ISSUE_CODES.ledgerFields),
    true,
  );
  assert.ok(missing.errors.some((issue) => issue.params["field"] === "action"));

  const unexpected = JSON.stringify({
    seq: 1,
    ts: FIXED_NOW_ISO,
    action: "reject",
    proposal_id: "P-0001",
    kind: "create",
    rule_id: "REG-FAC-001",
    rule_version: 1,
    by: "Ana Pérez",
    prev_hash: GENESIS_PREV_HASH,
    hash: "0".repeat(64),
  });
  writeLedgerText(fixture.paths, `${unexpected}\n`);
  const report = runCheck(fixture.paths);
  const issue = report.errors.find((entry) => entry.code === ISSUE_CODES.ledgerFields);
  assert.equal(issue?.params["field"], "rule_version");
  assert.equal(issue?.params["reason"], CHECK_REASONS.unexpected);
});

test("check reports ledger_hash when an entry is modified without recomputing its hash", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const original = ledgerText(fixture.paths);
  const tampered = original.replace('"by":"Ana Pérez"', '"by":"Otra Persona"');
  assert.notEqual(tampered, original);
  writeLedgerText(fixture.paths, tampered);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.ledgerHash]);
  assert.equal(report.errors[0]?.file, "norma/ledger.jsonl");
  assert.equal(report.errors[0]?.params["line"], 1);
  assert.equal(report.errors[0]?.params["seq"], 1);
  assert.equal(report.errors[0]?.line, 1);
});

test("check reports ledger_secuencia when sequence numbers are not consecutive from one", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  seedProposal(fixture.paths, rejectedProposalMarkdown("P-0001", "REG-A-001"));
  seedProposal(fixture.paths, rejectedProposalMarkdown("P-0002", "REG-B-001"));
  const first = requireOk(
    buildLedgerEntry({
      seq: 2,
      ts: FIXED_NOW_ISO,
      action: "reject",
      proposal_id: "P-0001",
      kind: "create",
      rule_id: "REG-A-001",
      by: "Ana Pérez",
      prev_hash: GENESIS_PREV_HASH,
    }),
  );
  const second = requireOk(
    buildLedgerEntry({
      seq: 3,
      ts: FIXED_NOW_ISO,
      action: "reject",
      proposal_id: "P-0002",
      kind: "create",
      rule_id: "REG-B-001",
      by: "Ana Pérez",
      prev_hash: first.hash,
    }),
  );
  writeLedgerText(fixture.paths, `${serializeLedgerEntry(first)}\n${serializeLedgerEntry(second)}\n`);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.ledgerSequence]);
  assert.equal(report.errors[0]?.params["line"], 1);
  assert.equal(report.errors[0]?.params["expected"], 1);
  assert.equal(report.errors[0]?.params["actual"], 2);
});

test("check reports ledger_encadenamiento when prev_hash does not match the previous entry", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  seedProposal(fixture.paths, rejectedProposalMarkdown("P-0001", "REG-A-001"));
  seedProposal(fixture.paths, rejectedProposalMarkdown("P-0002", "REG-B-001"));
  const first = requireOk(
    buildLedgerEntry({
      seq: 1,
      ts: FIXED_NOW_ISO,
      action: "reject",
      proposal_id: "P-0001",
      kind: "create",
      rule_id: "REG-A-001",
      by: "Ana Pérez",
      prev_hash: GENESIS_PREV_HASH,
    }),
  );
  const second = requireOk(
    buildLedgerEntry({
      seq: 2,
      ts: FIXED_NOW_ISO,
      action: "reject",
      proposal_id: "P-0002",
      kind: "create",
      rule_id: "REG-B-001",
      by: "Ana Pérez",
      prev_hash: GENESIS_PREV_HASH,
    }),
  );
  writeLedgerText(fixture.paths, `${serializeLedgerEntry(first)}\n${serializeLedgerEntry(second)}\n`);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.ledgerChain]);
  assert.equal(report.errors[0]?.params["line"], 2);
  assert.equal(report.errors[0]?.params["seq"], 2);
  assert.equal(report.errors[0]?.params["expected"], first.hash);
  assert.equal(report.errors[0]?.params["actual"], GENESIS_PREV_HASH);
});
