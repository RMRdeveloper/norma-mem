import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { createCliWorkspace, jsonShape, runNorma, seedRuleWithCli } from "./cli-helpers.ts";
import { mcpCheckReport, runCliCheckJson, snapshotWorkspaceData, type CheckReportJson, withMcp } from "./f7-helpers.ts";
import { callToolJson, callToolText } from "./mcp-helpers.ts";

const READ_COMMANDS: readonly (readonly string[])[] = [
  ["show", "REG-I18N-HASH-001", "--json"],
  ["list", "--json"],
  ["search", "inmutable", "--json"],
  ["context", "inmutable", "--json"],
  ["review", "--json"],
  ["review", "P-0002", "--json"],
  ["check", "--json"],
];

function assertReadOnlyCliCommands(root: string, before: ReturnType<typeof snapshotWorkspaceData>): void {
  for (const lang of ["es", "en-US"] as const) {
    for (const args of READ_COMMANDS) {
      const result = runNorma([...args, "--lang", lang], { cwd: root });
      assert.equal(result.status, 0, `${lang}:${args.join(" ")}:${result.stderr}`);
      assert.equal(result.stderr, "");
    }
  }
  assert.deepEqual(snapshotWorkspaceData(root), before);
}

async function assertReadOnlyMcpCommands(
  root: string,
  before: ReturnType<typeof snapshotWorkspaceData>,
): Promise<void> {
  await withMcp({ cwd: root, args: ["--lang", "en-US"] }, async (session) => {
    const got = await callToolJson<{ readonly meta: { readonly id: string } }>(session, "norma_get_rule", {
      rule_id: "REG-I18N-HASH-001",
    });
    assert.equal(got.meta.id, "REG-I18N-HASH-001");
    const search = await callToolJson<{ readonly results: readonly { readonly id: string }[] }>(
      session,
      "norma_search_rules",
      {
        query: "inmutable",
      },
    );
    assert.equal(search.results.length, 1);
    await callToolJson(session, "norma_list_rules", {});
    await callToolJson(session, "norma_list_proposals", {});
    const review = await callToolJson<{ readonly diff?: string }>(session, "norma_review_proposal", {
      proposal_id: "P-0002",
    });
    assert.equal(typeof review.diff, "string");
    const context = await callToolText(session, "norma_context", { task: "inmutable" });
    assert.equal(context.trim().length > 0, true);
    await mcpCheckReport(session);
  });
  assert.deepEqual(snapshotWorkspaceData(root), before);
}

async function assertLocaleSwitchKeepsData(
  root: string,
  before: ReturnType<typeof snapshotWorkspaceData>,
): Promise<void> {
  await withMcp({ cwd: root }, async (session) => {
    const english = await callToolJson<{ readonly locale: string }>(session, "norma_init_project", { locale: "en-US" });
    assert.equal(english.locale, "en-US");
    assert.deepEqual(snapshotWorkspaceData(root), before);
    const spanish = await callToolJson<{ readonly locale: string }>(session, "norma_init_project", { locale: "es" });
    assert.equal(spanish.locale, "es");
    assert.deepEqual(snapshotWorkspaceData(root), before);
  });
}

export async function assertLocaleInvariantHashes(): Promise<void> {
  const fixture = createCliWorkspace("es");
  try {
    const root = fixture.root;
    seedRuleWithCli(root, {
      id: "REG-I18N-HASH-001",
      title: "Regla inmutable",
      owner: "Ventas",
      body: "Contenido inmutable para idiomas.",
    });
    const proposed = runNorma(
      ["propose", "--kind", "update", "--id", "REG-I18N-HASH-001", "--body", "Propuesta pendiente para revisar."],
      { cwd: root },
    );
    assert.equal(proposed.status, 0, proposed.stderr);
    assert.match(proposed.stdout, /P-0002/u);
    const before = snapshotWorkspaceData(root);
    assertReadOnlyCliCommands(root, before);
    await assertReadOnlyMcpCommands(root, before);
    await assertLocaleSwitchKeepsData(root, before);
    assert.deepEqual(snapshotWorkspaceData(root), before);
  } finally {
    fixture.cleanup();
  }
}

async function assertMcpLocalizedCheck(
  root: string,
  spanish: CheckReportJson,
  english: CheckReportJson,
): Promise<void> {
  await withMcp({ cwd: root, args: ["--lang", "es"] }, async (session) => {
    const report = await mcpCheckReport(session);
    assert.deepEqual(jsonShape(report), jsonShape(spanish));
    assert.deepEqual(
      report.errors.map((issue) => issue.code),
      spanish.errors.map((issue) => issue.code),
    );
    assert.deepEqual(report.errors, spanish.errors);
  });
  await withMcp({ cwd: root, args: ["--lang", "en-US"] }, async (session) => {
    const report = await mcpCheckReport(session);
    assert.deepEqual(jsonShape(report), jsonShape(english));
    assert.deepEqual(
      report.errors.map((issue) => issue.code),
      english.errors.map((issue) => issue.code),
    );
    assert.deepEqual(report.errors, english.errors);
    assert.notEqual(report.errors[0]?.message, spanish.errors[0]?.message);
  });
}

export async function assertStableKeysAndCodes(): Promise<void> {
  const fixture = createCliWorkspace("es");
  try {
    const root = fixture.root;
    seedRuleWithCli(root, {
      id: "REG-I18N-KEYS-001",
      title: "Regla con deriva",
      owner: "Ventas",
      body: "Contenido aprobado.",
    });
    const path = join(root, "norma", "rules", "REG-I18N-KEYS-001.md");
    writeFileSync(path, `${readFileSync(path, "utf8")}Edición manual no aprobada.\n`, "utf8");
    const spanish = runCliCheckJson(root, { args: ["--lang", "es"] });
    const english = runCliCheckJson(root, { args: ["--lang", "en-US"] });
    assert.equal(spanish.report.ok, false);
    assert.equal(english.report.ok, false);
    assert.deepEqual(jsonShape(english.report), jsonShape(spanish.report));
    assert.deepEqual(
      english.report.errors.map((issue) => issue.code),
      spanish.report.errors.map((issue) => issue.code),
    );
    assert.equal(
      spanish.report.errors.some((issue) => issue.code === "regla_alterada"),
      true,
    );
    assert.notEqual(spanish.report.errors[0]?.message, english.report.errors[0]?.message);
    await assertMcpLocalizedCheck(root, spanish.report, english.report);
  } finally {
    fixture.cleanup();
  }
}
