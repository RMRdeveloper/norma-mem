import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

import { initWorkspace, loadConfig, parseConfig, updateWorkspaceLocale, workspacePaths } from "#core/config.ts";
import { parseRule, ruleToMarkdown } from "#core/rules.ts";
import { loadSnapshot } from "#core/snapshot.ts";
import { appendLedgerLine } from "#core/store.ts";
import { ERROR_CODES, ERROR_REASONS, SUPPORTED_LOCALES, type Locale } from "#core/types.ts";
import { getMessages, resolveLocale } from "#i18n/index.ts";

import { makeTempDir, makeWorkspace, requireErr, requireOk, seedRule } from "./helpers.ts";

const RULE_MARKDOWN = `---
id: REG-FAC-001
title: Facturación mensual
status: active
version: 1
owner: Finanzas
tags:
  - facturacion
scope:
  - billing
updated_at: "2027-01-01"
approved_by: "Ronald M."
---

Las facturas se emiten el último día hábil de cada mes.
`;

function initAt(root: string, locale: Locale = "es", includeAgents = true) {
  return initWorkspace({
    root,
    locale,
    templates: getMessages(locale).templates,
    includeAgents,
  });
}

function fixtureRoot(t: TestContext): string {
  const root = makeTempDir();
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  return root;
}

for (const locale of SUPPORTED_LOCALES) {
  test(`initWorkspace creates the complete localized structure in ${locale}`, (t) => {
    const root = fixtureRoot(t);
    const result = initAt(root, locale);
    const paths = workspacePaths(root);
    const messages = getMessages(locale);

    assert.equal(result.root, root);
    assert.equal(result.locale, locale);
    assert.equal(result.agentsUpdated, true);
    assert.deepEqual(result.created, [
      "norma",
      "norma/config.json",
      "norma/README.md",
      "norma/rules",
      "norma/proposals",
      "norma/ledger.jsonl",
      "AGENTS.md",
    ]);
    assert.deepEqual(result.existing, []);
    assert.equal(readFileSync(paths.configPath, "utf8"), `{\n  "schema_version": 1,\n  "locale": "${locale}"\n}\n`);
    assert.equal(readFileSync(paths.readmePath, "utf8"), `${messages.templates.normaReadme()}\n`);
    assert.equal(readFileSync(paths.agentsPath, "utf8"), `${messages.templates.agentsBlock()}\n`);
    assert.equal(readFileSync(paths.ledgerPath, "utf8"), "");
    assert.deepEqual(readdirSync(paths.rulesDir), []);
    assert.deepEqual(readdirSync(paths.proposalsDir), []);
    assert.equal(existsSync(join(paths.rulesDir, "REG-FAC-001.md")), false);
  });
}

test("initWorkspace is idempotent and never overwrites existing files or the AGENTS block", (t) => {
  const root = fixtureRoot(t);
  const first = initAt(root, "es");
  const paths = workspacePaths(root);
  const before = {
    config: readFileSync(paths.configPath, "utf8"),
    readme: readFileSync(paths.readmePath, "utf8"),
    agents: readFileSync(paths.agentsPath, "utf8"),
  };

  const second = initAt(root, "en-US");
  assert.equal(second.agentsUpdated, false);
  assert.equal(second.locale, "es");
  assert.deepEqual(second.created, []);
  assert.deepEqual(second.existing, first.created);
  assert.equal(readFileSync(paths.configPath, "utf8"), before.config);
  assert.equal(readFileSync(paths.readmePath, "utf8"), before.readme);
  assert.equal(readFileSync(paths.agentsPath, "utf8"), before.agents);
  assert.equal(readFileSync(paths.agentsPath, "utf8").split("<!-- norma:start -->").length, 2);
});

test("initWorkspace with includeAgents false skips AGENTS.md and a later init adds only that block", (t) => {
  const root = fixtureRoot(t);
  const paths = workspacePaths(root);
  const first = initAt(root, "es", false);
  assert.equal(first.agentsUpdated, false);
  assert.equal(first.created.includes("AGENTS.md"), false);
  assert.equal(existsSync(paths.agentsPath), false);
  const readmeBefore = readFileSync(paths.readmePath, "utf8");

  const second = initAt(root, "en-US", true);
  assert.equal(second.agentsUpdated, true);
  assert.deepEqual(second.created, ["AGENTS.md"]);
  assert.equal(existsSync(paths.agentsPath), true);
  assert.equal(readFileSync(paths.agentsPath, "utf8"), `${getMessages("en-US").templates.agentsBlock()}\n`);
  assert.equal(readFileSync(paths.readmePath, "utf8"), readmeBefore);
  assert.equal(requireOk(loadConfig(paths)).locale, "es");
});

test("initWorkspace appends the block to an existing AGENTS.md after one blank line", (t) => {
  const root = fixtureRoot(t);
  const paths = workspacePaths(root);
  writeFileSync(paths.agentsPath, "# Instrucciones propias\r\n\r\nNo borrar.\r\n", "utf8");
  const block = getMessages("es").templates.agentsBlock();

  const first = initAt(root);
  assert.equal(first.agentsUpdated, true);
  assert.equal(first.created.includes("AGENTS.md"), false);
  assert.equal(first.existing.includes("AGENTS.md"), true);
  const expected = `# Instrucciones propias\n\nNo borrar.\n\n${block}\n`;
  assert.equal(readFileSync(paths.agentsPath, "utf8"), expected);

  const second = initAt(root);
  assert.equal(second.agentsUpdated, false);
  assert.equal(readFileSync(paths.agentsPath, "utf8"), expected);
});

test("initWorkspace leaves an existing AGENTS.md block untouched even if its text is custom", (t) => {
  const root = fixtureRoot(t);
  const paths = workspacePaths(root);
  const original = "# Notas\n\n<!-- norma:start -->\nBloque personalizado.\n<!-- norma:end -->\n";
  writeFileSync(paths.agentsPath, original, "utf8");
  const result = initAt(root);
  assert.equal(result.agentsUpdated, false);
  assert.equal(readFileSync(paths.agentsPath, "utf8"), original);
});

test("parseConfig validates schema_version and locale and loadConfig handles missing or invalid JSON", (t) => {
  assert.deepEqual(requireOk(parseConfig({ schema_version: 1 })), { schema_version: 1 });
  assert.deepEqual(requireOk(parseConfig({ schema_version: 1, locale: "en-US" })), {
    schema_version: 1,
    locale: "en-US",
  });

  const notObject = requireErr(parseConfig(null));
  assert.equal(notObject.code, ERROR_CODES.invalidConfig);
  assert.equal(notObject.params["reason"], ERROR_REASONS.invalidConfigShape);

  const unsupported = requireErr(parseConfig({ schema_version: 2 }));
  assert.equal(unsupported.code, ERROR_CODES.invalidConfig);
  assert.equal(unsupported.params["reason"], ERROR_REASONS.unsupportedSchemaVersion);
  assert.equal(unsupported.params["value"], "2");

  const badLocale = requireErr(parseConfig({ schema_version: 1, locale: "fr" }));
  assert.equal(badLocale.code, ERROR_CODES.invalidConfig);
  assert.equal(badLocale.params["reason"], ERROR_REASONS.invalidLocale);
  assert.equal(badLocale.params["value"], "fr");

  const root = fixtureRoot(t);
  const missing = requireErr(loadConfig(workspacePaths(root)));
  assert.equal(missing.code, ERROR_CODES.invalidConfig);
  assert.equal(missing.params["reason"], ERROR_REASONS.missingConfig);

  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  writeFileSync(fixture.paths.configPath, "{ no es json", "utf8");
  const invalidJson = requireErr(loadConfig(fixture.paths));
  assert.equal(invalidJson.code, ERROR_CODES.invalidConfig);
  assert.equal(invalidJson.params["reason"], ERROR_REASONS.invalidJson);
  assert.ok(invalidJson.cause instanceof Error);
});

test("workspace config locale participates in the --lang > NORMA_LANG > config > es precedence", (t) => {
  const fixture = makeWorkspace({ locale: "en-US" });
  t.after(fixture.cleanup);
  const config = requireOk(loadConfig(fixture.paths));
  assert.equal(config.locale, "en-US");

  const fromConfig = requireOk(resolveLocale({ config: config.locale }));
  assert.deepEqual(fromConfig, { locale: "en-US", source: "config" });

  const fromEnv = requireOk(resolveLocale({ env: "es", config: config.locale }));
  assert.deepEqual(fromEnv, { locale: "es", source: "env" });

  const fromFlag = requireOk(resolveLocale({ flag: "es", env: "en-US", config: config.locale }));
  assert.deepEqual(fromFlag, { locale: "es", source: "flag" });

  const defaulted = requireOk(resolveLocale({}));
  assert.deepEqual(defaulted, { locale: "es", source: "default" });
});

test("changing the workspace locale leaves rule bytes, serialization and hashes unchanged", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  seedRule(fixture.paths, RULE_MARKDOWN);
  const rulePath = join(fixture.paths.rulesDir, "REG-FAC-001.md");
  const bytesBefore = readFileSync(rulePath);
  const hashBefore = createHash("sha256").update(bytesBefore).digest("hex");

  writeFileSync(fixture.paths.configPath, '{\n  "schema_version": 1,\n  "locale": "en-US"\n}\n', "utf8");
  const config = requireOk(loadConfig(fixture.paths));
  const resolved = requireOk(resolveLocale({ config: config.locale }));
  assert.equal(resolved.locale, "en-US");

  const bytesAfter = readFileSync(rulePath);
  const hashAfter = createHash("sha256").update(bytesAfter).digest("hex");
  assert.equal(hashAfter, hashBefore);
  assert.deepEqual(bytesAfter, bytesBefore);

  const snapshot = loadSnapshot(fixture.paths);
  const [snapshotRule] = snapshot.rules;
  assert.ok(snapshotRule);
  const rule = requireOk(parseRule(bytesAfter.toString("utf8")));
  assert.equal(ruleToMarkdown(rule), bytesAfter.toString("utf8"));
  assert.equal(ruleToMarkdown(snapshotRule), bytesBefore.toString("utf8"));
});

test("updateWorkspaceLocale changes only config.locale and preserves extra config fields", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  seedRule(fixture.paths, RULE_MARKDOWN);
  appendLedgerLine(fixture.paths, '{"seq":1}');
  writeFileSync(
    fixture.paths.configPath,
    '{\n  "schema_version": 1,\n  "locale": "es",\n  "custom": true\n}\n',
    "utf8",
  );
  const rulePath = join(fixture.paths.rulesDir, "REG-FAC-001.md");
  const ruleBefore = readFileSync(rulePath);
  const ledgerBefore = readFileSync(fixture.paths.ledgerPath);

  const updated = requireOk(updateWorkspaceLocale(fixture.paths, "en-US"));
  assert.deepEqual(updated, { schema_version: 1, locale: "en-US" });
  const config = requireOk(loadConfig(fixture.paths));
  assert.equal(config.locale, "en-US");
  const stored: unknown = JSON.parse(readFileSync(fixture.paths.configPath, "utf8"));
  assert.equal(typeof stored === "object" && stored !== null && "custom" in stored && stored.custom, true);
  assert.deepEqual(readFileSync(rulePath), ruleBefore);
  assert.deepEqual(readFileSync(fixture.paths.ledgerPath), ledgerBefore);
});
