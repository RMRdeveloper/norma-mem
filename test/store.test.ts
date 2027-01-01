import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { serializeFrontmatter } from "#core/frontmatter.ts";
import { parseProposalId, parseRuleId } from "#core/rules.ts";
import { loadSnapshot } from "#core/snapshot.ts";
import {
  appendLedgerLine,
  createProposalExclusive,
  nextProposalId,
  readLedgerLines,
  ruleFileExists,
  writeProposalAtomic,
  writeRuleAtomic,
} from "#core/store.ts";
import { ERROR_CODES, type WorkspacePaths } from "#core/types.ts";

import { makeWorkspace, requireErr, requireOk, seedProposal, seedRule } from "./helpers.ts";

function ruleMarkdown(id: string, title: string): string {
  return serializeFrontmatter(
    {
      id,
      title,
      status: "active",
      version: 1,
      owner: "Ventas",
      tags: [],
      scope: [],
      updated_at: "2027-01-01",
      approved_by: "Ronald M.",
    },
    `Cuerpo de ${id}.`,
  );
}

function proposalMarkdown(): string {
  return serializeFrontmatter(
    {
      id: "P-0001",
      kind: "create",
      status: "pending",
      rule_id: "REG-NEW-001",
      title: "Nueva regla",
      author: "agente",
      created_at: "2027-01-01T05:00:00.000Z",
      owner: "Ventas",
    },
    "Contenido de la propuesta.",
  );
}

function writeFile(paths: WorkspacePaths, name: string): void {
  writeFileSync(join(paths.proposalsDir, name), "contenido", "utf8");
}

test("nextProposalId takes the highest existing sequence and pads to at least four digits", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  assert.equal(nextProposalId(fixture.paths), "P-0001");

  writeFile(fixture.paths, "P-0001.md");
  writeFile(fixture.paths, "P-0007.md");
  writeFile(fixture.paths, "P-0003.md");
  writeFile(fixture.paths, "notas.md");
  writeFile(fixture.paths, "P-001.md");
  writeFile(fixture.paths, "P-0009.txt");
  assert.equal(nextProposalId(fixture.paths), "P-0008");

  writeFile(fixture.paths, "P-9999.md");
  assert.equal(nextProposalId(fixture.paths), "P-10000");
});

test("createProposalExclusive creates once and reports idConflict without overwriting", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const id = requireOk(parseProposalId("P-0001"));

  assert.equal(requireOk(createProposalExclusive(fixture.paths, id, "primera versión")), true);
  const error = requireErr(createProposalExclusive(fixture.paths, id, "segunda versión"));
  assert.equal(error.code, ERROR_CODES.idConflict);
  assert.equal(error.params["id"], "P-0001");
  assert.equal(readFileSync(join(fixture.paths.proposalsDir, "P-0001.md"), "utf8"), "primera versión");
  assert.deepEqual(readdirSync(fixture.paths.proposalsDir), ["P-0001.md"]);
});

test("atomic rule and proposal writes preserve exact content and leave no temporary files", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const ruleId = requireOk(parseRuleId("REG-FAC-001"));
  const proposalId = requireOk(parseProposalId("P-0001"));
  const ruleContent = ruleMarkdown("REG-FAC-001", "Facturación");
  const updatedRuleContent = `${ruleContent}\nAjuste final.\n`;
  const proposalContent = proposalMarkdown();

  writeRuleAtomic(fixture.paths, ruleId, ruleContent);
  assert.equal(readFileSync(join(fixture.paths.rulesDir, "REG-FAC-001.md"), "utf8"), ruleContent);
  assert.deepEqual(readdirSync(fixture.paths.rulesDir), ["REG-FAC-001.md"]);

  writeRuleAtomic(fixture.paths, ruleId, updatedRuleContent);
  assert.equal(readFileSync(join(fixture.paths.rulesDir, "REG-FAC-001.md"), "utf8"), updatedRuleContent);
  assert.deepEqual(readdirSync(fixture.paths.rulesDir), ["REG-FAC-001.md"]);

  writeProposalAtomic(fixture.paths, proposalId, proposalContent);
  assert.equal(readFileSync(join(fixture.paths.proposalsDir, "P-0001.md"), "utf8"), proposalContent);
  assert.deepEqual(readdirSync(fixture.paths.proposalsDir), ["P-0001.md"]);
});

test("appendLedgerLine appends JSONL lines and readLedgerLines normalizes line endings", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const first = '{"seq":1,"action":"approve"}';
  const second = '{"seq":2,"action":"reject"}';
  appendLedgerLine(fixture.paths, first);
  appendLedgerLine(fixture.paths, second);
  assert.equal(readFileSync(fixture.paths.ledgerPath, "utf8"), `${first}\n${second}\n`);
  assert.deepEqual(readLedgerLines(fixture.paths), [first, second]);

  writeFileSync(fixture.paths.ledgerPath, '{"seq":1}\r\n\r\n{"seq":2}\r\n', "utf8");
  assert.deepEqual(readLedgerLines(fixture.paths), ['{"seq":1}', "", '{"seq":2}']);
  assert.throws(() => appendLedgerLine(fixture.paths, ""), Error);
  assert.throws(() => appendLedgerLine(fixture.paths, `${first}\n${second}`), Error);
});

test("loadSnapshot returns valid rules and proposals sorted by file name plus ledger lines", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  seedRule(fixture.paths, ruleMarkdown("REG-B-001", "Regla B"));
  seedRule(fixture.paths, ruleMarkdown("REG-A-001", "Regla A"));
  writeFileSync(join(fixture.paths.rulesDir, "REG-BAD-001.md"), "sin frontmatter", "utf8");
  seedProposal(fixture.paths, proposalMarkdown());
  writeFileSync(join(fixture.paths.proposalsDir, "P-BAD.md"), "---\nid: roto\n---\n", "utf8");
  assert.equal(ruleFileExists(fixture.paths, requireOk(parseRuleId("REG-BAD-001"))), true);
  assert.equal(ruleFileExists(fixture.paths, requireOk(parseRuleId("REG-MISSING-001"))), false);
  appendLedgerLine(fixture.paths, '{"seq":1}');
  appendLedgerLine(fixture.paths, '{"seq":2}');

  const snapshot = loadSnapshot(fixture.paths);
  assert.deepEqual(
    snapshot.rules.map((rule) => rule.id),
    ["REG-A-001", "REG-B-001"],
  );
  assert.deepEqual(
    snapshot.proposals.map((proposal) => proposal.id),
    ["P-0001"],
  );
  assert.deepEqual(snapshot.ledgerLines, ['{"seq":1}', '{"seq":2}']);
});
