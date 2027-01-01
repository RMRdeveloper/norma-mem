import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { serializeFrontmatter } from "#core/frontmatter.ts";
import { ruleToMarkdown } from "#core/rule-document.ts";
import { ERROR_REASONS, ISSUE_CODES, type IssueCode } from "#core/types.ts";

import { createApprovedRule, proposeAndApprove, readRuleText, seedApprovedRule, writeRuleText } from "./f4-helpers.ts";
import { FIXED_NOW_ISO, makeRule, makeWorkspace, seedProposal } from "./helpers.ts";

function codes(report: { readonly errors: readonly { readonly code: IssueCode }[] }): readonly IssueCode[] {
  return report.errors.map((issue) => issue.code);
}

const CONFIG_CASES = [
  { name: "missing config", content: undefined, reason: ERROR_REASONS.missingConfig },
  { name: "invalid JSON", content: "{ bad", reason: ERROR_REASONS.invalidJson },
  { name: "unsupported schema", content: '{"schema_version":2}', reason: ERROR_REASONS.unsupportedSchemaVersion },
  { name: "invalid locale", content: '{"schema_version":1,"locale":"fr"}', reason: ERROR_REASONS.invalidLocale },
] as const;

test("runCheck reports clean workspaces with zero stats", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const report = runCheck(fixture.paths);
  assert.deepEqual(report, {
    ok: true,
    errors: [],
    warnings: [],
    stats: { rules: 0, active: 0, deprecated: 0, proposals: 0, pending: 0, ledger_entries: 0 },
  });
});

test("check reports config_invalida for missing, malformed and unsupported config files", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  for (const configCase of CONFIG_CASES) {
    if (configCase.content === undefined) {
      rmSync(fixture.paths.configPath, { force: true });
    } else {
      writeFileSync(fixture.paths.configPath, configCase.content, "utf8");
    }
    const report = runCheck(fixture.paths);
    assert.equal(report.ok, false, configCase.name);
    assert.deepEqual(codes(report), [ISSUE_CODES.invalidConfig], configCase.name);
    const [issue] = report.errors;
    assert.equal(issue?.file, "norma/config.json");
    assert.equal(issue?.params["reason"], configCase.reason, configCase.name);
    assert.equal(issue?.severity, "error");
  }
});

test("check reports regla_invalida for malformed rule files", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  for (const content of ["sin frontmatter", "---\nid: REG-BAD-001\ntitle: x\n---\n\nCuerpo.\n"]) {
    writeRuleText(fixture.paths, "REG-BAD-001.md", content);
    const report = runCheck(fixture.paths);
    assert.equal(report.ok, false);
    assert.deepEqual(codes(report), [ISSUE_CODES.invalidRule]);
    assert.equal(report.errors[0]?.file, "norma/rules/REG-BAD-001.md");
    assert.deepEqual(report.stats, {
      rules: 1,
      active: 0,
      deprecated: 0,
      proposals: 0,
      pending: 0,
      ledger_entries: 0,
    });
  }
});

test("check reports regla_campo_desconocido as a warning while keeping the approved rule valid", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const markdown = ruleToMarkdown(makeRule({ id: "REG-EXT-001", title: "Con extra", body: "Cuerpo válido." })).replace(
    "\n---\n\n",
    "\nzeta: final\nalpha: primero\n---\n\n",
  );
  seedApprovedRule(fixture.paths, markdown);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, true);
  assert.deepEqual(codes(report), []);
  assert.deepEqual(
    report.warnings.map((issue) => [issue.code, issue.params["field"], issue.severity]),
    [
      [ISSUE_CODES.unknownRuleField, "alpha", "warning"],
      [ISSUE_CODES.unknownRuleField, "zeta", "warning"],
    ],
  );
  assert.equal(report.warnings[0]?.file, "norma/rules/REG-EXT-001.md");
  assert.equal(report.stats.rules, 1);
  assert.equal(report.stats.active, 1);
});

test("check reports id_duplicado when two rule files share an id", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const markdown = ruleToMarkdown(makeRule({ id: "REG-FAC-001", title: "Facturación", body: "Cuerpo válido." }));
  seedApprovedRule(fixture.paths, markdown);
  writeRuleText(fixture.paths, "COPY.md", markdown);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.ok(codes(report).includes(ISSUE_CODES.duplicateId));
  assert.ok(codes(report).includes(ISSUE_CODES.fileNameMismatch));
  const duplicate = report.errors.find((issue) => issue.code === ISSUE_CODES.duplicateId);
  assert.equal(duplicate?.file === "norma/rules/COPY.md" || duplicate?.file === "norma/rules/REG-FAC-001.md", true);
  assert.equal(duplicate?.params["id"], "REG-FAC-001");
});

test("check reports nombre_archivo when the filename does not match the rule id", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const markdown = ruleToMarkdown(makeRule({ id: "REG-FAC-001", title: "Facturación", body: "Cuerpo válido." }));
  seedApprovedRule(fixture.paths, markdown);
  rmSync(`${fixture.paths.rulesDir}/REG-FAC-001.md`);
  writeRuleText(fixture.paths, "WRONG-NAME.md", markdown);
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.fileNameMismatch]);
  assert.equal(report.errors[0]?.params["id"], "REG-FAC-001");
  assert.equal(report.errors[0]?.params["expected"], "REG-FAC-001.md");
  assert.equal(report.errors[0]?.params["actual"], "WRONG-NAME.md");
});

test("check reports relacion_rota for rules and pending proposals with missing targets", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const broken = makeRule({
    id: "REG-REL-001",
    title: "Relación rota",
    body: "Cuerpo válido.",
    relations: [{ type: "depends_on", target: "REG-MISSING-001" }],
  });
  seedApprovedRule(fixture.paths, ruleToMarkdown(broken));
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.brokenRelation]);
  assert.equal(report.errors[0]?.file, "norma/rules/REG-REL-001.md");
  assert.equal(report.errors[0]?.params["target"], "REG-MISSING-001");
});

test("check reports relacion_rota for pending proposals whose target rule does not exist", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  seedProposal(
    fixture.paths,
    serializeFrontmatter(
      {
        id: "P-0001",
        kind: "create",
        status: "pending",
        rule_id: "REG-NEW-001",
        title: "Nueva",
        author: "tester",
        created_at: FIXED_NOW_ISO,
        owner: "Ventas",
        relations: [{ type: "depends_on", target: "REG-MISSING-001" }],
      },
      "Contenido.",
    ),
  );
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, false);
  assert.deepEqual(codes(report), [ISSUE_CODES.brokenRelation]);
  assert.equal(report.errors[0]?.file, "norma/proposals/P-0001.md");
  assert.equal(report.errors[0]?.params["target"], "REG-MISSING-001");
});

test("check reports relation codes for invalid, self-referencing and duplicate relations in rules", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const cases = [
    {
      name: "unsupported type",
      relations: [{ type: "blocks", target: "REG-A-001" }],
      code: ISSUE_CODES.invalidRelation,
    },
    { name: "not a list", relations: "depends_on:REG-A-001", code: ISSUE_CODES.invalidRelation },
    {
      name: "self reference",
      relations: [{ type: "related_to", target: "REG-REL-001" }],
      code: ISSUE_CODES.selfReferencingRelation,
    },
    {
      name: "duplicate pair",
      relations: [
        { type: "related_to", target: "REG-A-001" },
        { type: "related_to", target: "REG-A-001" },
      ],
      code: ISSUE_CODES.duplicateRelation,
    },
  ] as const;
  for (const relationCase of cases) {
    const markdown = serializeFrontmatter(
      {
        id: "REG-REL-001",
        title: "Relación inválida",
        status: "active",
        version: 1,
        owner: "Ventas",
        tags: [],
        scope: [],
        relations: relationCase.relations,
        updated_at: "2027-01-01",
        approved_by: "Ana Pérez",
      },
      "Cuerpo válido.",
    );
    writeRuleText(fixture.paths, "REG-REL-001.md", markdown);
    const report = runCheck(fixture.paths);
    assert.equal(report.ok, false, relationCase.name);
    assert.deepEqual(codes(report), [relationCase.code], relationCase.name);
    assert.equal(report.errors[0]?.file, "norma/rules/REG-REL-001.md");
  }
});

test("check emits relacion_con_deprecada as a warning for valid links to deprecated rules", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-BASE-001", "Base", "Contenido base.");
  proposeAndApprove(fixture.paths, {
    kind: "create",
    ruleId: "REG-USE-001",
    title: "Uso de base",
    owner: "Ventas",
    relations: [{ type: "depends_on", target: "REG-BASE-001" }],
    body: "Depende de la base.",
  });
  proposeAndApprove(fixture.paths, {
    kind: "deprecate",
    ruleId: "REG-BASE-001",
    body: "Base obsoleta.",
  });
  const report = runCheck(fixture.paths);
  assert.equal(report.ok, true);
  assert.deepEqual(codes(report), []);
  assert.deepEqual(
    report.warnings.map((issue) => [issue.code, issue.params["target"], issue.severity]),
    [[ISSUE_CODES.relationToDeprecated, "REG-BASE-001", "warning"]],
  );
  assert.equal(report.warnings[0]?.file, "norma/rules/REG-USE-001.md");
  assert.match(readRuleText(fixture.paths, "REG-BASE-001"), /status: deprecated/u);
});
