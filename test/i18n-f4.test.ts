import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { makeIssue } from "#core/check-report.ts";
import { runCheck } from "#core/check.ts";
import { NormaError } from "#core/result.ts";
import { ERROR_CODES, ISSUE_CODES, VALIDATION_REASONS, type Locale } from "#core/types.ts";
import { formatError, formatIssue, formatIssueMessage, getMessages } from "#i18n/index.ts";

import { proposeAndApprove, proposeAndReject, readWorkspaceData, type WorkspaceData } from "./f4-helpers.ts";
import { makeWorkspace } from "./helpers.ts";

function runWorkflow(locale: Locale): { readonly data: WorkspaceData; readonly config: string } {
  const fixture = makeWorkspace({ locale });
  try {
    proposeAndApprove(fixture.paths, {
      kind: "create",
      ruleId: "REG-FAC-001",
      title: "Facturación mensual",
      owner: "Finanzas",
      tags: ["facturacion"],
      scope: ["billing"],
      source: "Política v1",
      body: "Las facturas se emiten el último día hábil.",
    });
    proposeAndApprove(fixture.paths, {
      kind: "create",
      ruleId: "REG-DESC-001",
      title: "Descuento máximo",
      owner: "Ventas",
      relations: [{ type: "depends_on", target: "REG-FAC-001" }],
      body: "El descuento máximo manual es del 15 %.",
    });
    proposeAndApprove(fixture.paths, {
      kind: "update",
      ruleId: "REG-FAC-001",
      owner: "Cobranzas",
      body: "Las facturas se emiten el último día hábil.\n\nClientes anuales consolidan.",
    });
    proposeAndReject(fixture.paths, {
      kind: "create",
      ruleId: "REG-REJ-001",
      title: "Rechazada",
      owner: "Ventas",
      body: "No se aprueba.",
    });
    const report = runCheck(fixture.paths);
    assert.equal(report.ok, true);
    assert.deepEqual(report.errors, []);
    return {
      data: readWorkspaceData(fixture.paths),
      config: readFileSync(fixture.paths.configPath, "utf8"),
    };
  } finally {
    fixture.cleanup();
  }
}

test("the same governance workflow produces identical rules, proposals and ledger in es and en-US", () => {
  const spanish = runWorkflow("es");
  const english = runWorkflow("en-US");
  assert.deepEqual(english.data, spanish.data);
  assert.notEqual(english.config, spanish.config);
  assert.match(spanish.config, /"locale": "es"/u);
  assert.match(english.config, /"locale": "en-US"/u);
  for (const [fileName, hex] of Object.entries(spanish.data.rules)) {
    assert.equal(spanish.data.rules[fileName], english.data.rules[fileName]);
    assert.ok(hex.length > 0);
  }
});

test("every check issue code renders a non-empty localized message in both catalogs", () => {
  for (const code of Object.values(ISSUE_CODES)) {
    const issue = makeIssue({ code, file: "norma/archivo.md" });
    const spanish = formatIssueMessage("es", issue);
    const english = formatIssueMessage("en-US", issue);
    assert.ok(spanish.trim().length > 0, `es:${code}`);
    assert.ok(english.trim().length > 0, `en-US:${code}`);
  }
});

test("formatIssue renders severity, code, file and localized text with different labels per locale", () => {
  const error = makeIssue({
    code: ISSUE_CODES.alteredRule,
    params: { id: "REG-FAC-001", expected: "a", actual: "b" },
    file: "norma/rules/REG-FAC-001.md",
    line: 3,
  });
  const esLine = formatIssue("es", error);
  const enLine = formatIssue("en-US", error);
  assert.match(esLine, /^ERROR \[regla_alterada\] norma\/rules\/REG-FAC-001\.md: .*REG-FAC-001/u);
  assert.match(enLine, /^ERROR \[regla_alterada\] norma\/rules\/REG-FAC-001\.md: .*REG-FAC-001/u);
  assert.notEqual(esLine, enLine);

  const warning = makeIssue({
    code: ISSUE_CODES.relationToDeprecated,
    params: { target: "REG-OLD-001" },
    file: "norma/rules/REG-A.md",
  });
  assert.match(formatIssue("es", warning), /^AVISO \[relacion_con_deprecada\] norma\/rules\/REG-A\.md: /u);
  assert.match(formatIssue("en-US", warning), /^WARNING \[relacion_con_deprecada\] norma\/rules\/REG-A\.md: /u);
  assert.match(formatIssueMessage("es", warning), /REG-OLD-001/u);
  assert.match(formatIssueMessage("en-US", warning), /REG-OLD-001/u);
});

test("new validation reasons and id conflict reasons render actionable localized errors", () => {
  const cases = [
    {
      error: new NormaError(ERROR_CODES.validation, { reason: VALIDATION_REASONS.ruleNotFound, id: "REG-X" }),
      needle: "REG-X",
    },
    {
      error: new NormaError(ERROR_CODES.validation, { reason: VALIDATION_REASONS.ruleNotActive, id: "REG-X" }),
      needle: "REG-X",
    },
    {
      error: new NormaError(ERROR_CODES.validation, { reason: VALIDATION_REASONS.noChanges }),
      needleEs: "cambio",
      needleEn: "change",
    },
    { error: new NormaError(ERROR_CODES.idConflict, { id: "REG-X", reason: "rule_exists" }), needle: "REG-X" },
    { error: new NormaError(ERROR_CODES.idConflict, { id: "REG-X", reason: "pending_duplicate" }), needle: "REG-X" },
    { error: new NormaError(ERROR_CODES.idConflict, { id: "P-0001", reason: "file_exists" }), needle: "P-0001" },
  ] as const;
  for (const entry of cases) {
    const spanish = formatError("es", entry.error);
    const english = formatError("en-US", entry.error);
    const needleEs = "needleEs" in entry ? entry.needleEs : entry.needle;
    const needleEn = "needleEn" in entry ? entry.needleEn : entry.needle;
    assert.match(spanish, new RegExp(`^Error \\[${entry.error.code}\\]: .*${needleEs}`, "u"));
    assert.match(english, new RegExp(`^Error \\[${entry.error.code}\\]: .*${needleEn}`, "u"));
    assert.notEqual(spanish, english);
  }
});

test("localized issue messages differ between es and en-US for representative codes", () => {
  const es = getMessages("es");
  const en = getMessages("en-US");
  assert.equal(es.locale, "es");
  assert.equal(en.locale, "en-US");
  for (const [key, params] of [
    ["invalidConfig", { reason: "invalid_json" }],
    ["invalidRule", { reason: VALIDATION_REASONS.empty, field: "title" }],
    ["duplicateId", { id: "REG-A-001" }],
    ["stalePendingProposal", { proposal_id: "P-0001", rule_id: "REG-A-001", reason: "rule_exists" }],
    ["decisionWithoutProposal", { reason: "duplicate", proposal_id: "P-0001", seq: 2 }],
    ["ledgerFields", { line: 1, field: "by", reason: "missing" }],
  ] as const) {
    assert.notEqual(es.issues[key](params), en.issues[key](params), key);
  }
});
