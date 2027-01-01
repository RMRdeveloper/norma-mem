import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { initProject, type InitProjectInput } from "#core/init.ts";
import { ERROR_CODES, ERROR_REASONS, type Locale } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";

import { createApprovedRule, readWorkspaceData } from "./f4-helpers.ts";
import { makeTempDir, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

const templatesFor = (locale: Locale) => getMessages(locale).templates;

function inputFor(root: string, overrides: Partial<InitProjectInput> = {}): InitProjectInput {
  return { root, templatesFor, ...overrides };
}

test("initProject creates a new workspace in the explicitly requested locale", (t) => {
  const root = makeTempDir();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = requireOk(initProject(inputFor(root, { locale: "en-US" })));
  assert.equal(result.root, root);
  assert.equal(result.locale, "en-US");
  assert.equal(result.activeLocale, "en-US");
  assert.equal(result.localeSource, "flag");
  assert.equal(result.localeChanged, false);
  assert.equal(result.alreadyInitialized, false);
  assert.equal(result.agentsUpdated, true);
  assert.equal(result.warning, undefined);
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
  const config = JSON.parse(readFileSync(join(root, "norma", "config.json"), "utf8")) as { locale: string };
  assert.equal(config.locale, "en-US");
  assert.equal(readFileSync(join(root, "AGENTS.md"), "utf8"), `${getMessages("en-US").templates.agentsBlock()}\n`);
  assert.equal(
    readFileSync(join(root, "norma", "README.md"), "utf8"),
    `${getMessages("en-US").templates.normaReadme()}\n`,
  );
});

test("initProject applies locale precedence from explicit locale, environment, then default", (t) => {
  const fromEnvRoot = makeTempDir();
  const invalidEnvRoot = makeTempDir();
  const flagWinsRoot = makeTempDir();
  t.after(() => {
    for (const root of [fromEnvRoot, invalidEnvRoot, flagWinsRoot]) {
      rmSync(root, { recursive: true, force: true });
    }
  });
  const fromEnv = requireOk(initProject(inputFor(fromEnvRoot, { envLocale: "en-US" })));
  assert.equal(fromEnv.locale, "en-US");
  assert.equal(fromEnv.localeSource, "env");
  assert.equal(fromEnv.warning, undefined);

  const invalidEnv = requireOk(initProject(inputFor(invalidEnvRoot, { envLocale: "fr" })));
  assert.equal(invalidEnv.locale, "es");
  assert.equal(invalidEnv.localeSource, "default");
  assert.deepEqual(invalidEnv.warning, { code: "invalid_env_locale", value: "fr" });
  assert.equal(
    readFileSync(join(invalidEnvRoot, "AGENTS.md"), "utf8"),
    `${getMessages("es").templates.agentsBlock()}\n`,
  );

  const flagWins = requireOk(initProject(inputFor(flagWinsRoot, { locale: "es", envLocale: "en-US" })));
  assert.equal(flagWins.locale, "es");
  assert.equal(flagWins.localeSource, "flag");
});

test("initProject is idempotent on an existing workspace and does not update its locale by default", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const configBefore = readFileSync(fixture.paths.configPath, "utf8");
  const dataBefore = readWorkspaceData(fixture.paths);
  const result = requireOk(
    initProject(
      inputFor(fixture.root, {
        locale: "en-US",
        updateLocaleOnExisting: false,
      }),
    ),
  );
  assert.equal(result.alreadyInitialized, true);
  assert.equal(result.locale, "es");
  assert.equal(result.activeLocale, "en-US");
  assert.equal(result.localeSource, "flag");
  assert.equal(result.localeChanged, false);
  assert.equal(result.agentsUpdated, false);
  assert.deepEqual(result.created, []);
  assert.equal(result.existing.length, 7);
  assert.equal(readFileSync(fixture.paths.configPath, "utf8"), configBefore);
  assert.deepEqual(readWorkspaceData(fixture.paths), dataBefore);
});

test("initProject resolves the existing config locale when no higher priority locale is given", (t) => {
  const fixture = makeWorkspace({ locale: "en-US" });
  t.after(fixture.cleanup);
  const result = requireOk(initProject(inputFor(fixture.root)));
  assert.equal(result.locale, "en-US");
  assert.equal(result.activeLocale, "en-US");
  assert.equal(result.localeSource, "config");
  assert.equal(result.localeChanged, false);
  assert.equal(result.alreadyInitialized, true);

  const warned = requireOk(initProject(inputFor(fixture.root, { envLocale: "fr" })));
  assert.equal(warned.activeLocale, "en-US");
  assert.equal(warned.localeSource, "config");
  assert.deepEqual(warned.warning, { code: "invalid_env_locale", value: "fr" });
});

test("initProject with updateLocaleOnExisting changes only config.locale and preserves extra config fields", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  writeFileSync(
    fixture.paths.configPath,
    '{\n  "schema_version": 1,\n  "locale": "es",\n  "custom": true\n}\n',
    "utf8",
  );
  const dataBefore = readWorkspaceData(fixture.paths);
  const result = requireOk(
    initProject(
      inputFor(fixture.root, {
        locale: "en-US",
        updateLocaleOnExisting: true,
      }),
    ),
  );
  assert.equal(result.alreadyInitialized, true);
  assert.equal(result.locale, "en-US");
  assert.equal(result.activeLocale, "en-US");
  assert.equal(result.localeSource, "flag");
  assert.equal(result.localeChanged, true);
  assert.equal(result.agentsUpdated, false);
  assert.deepEqual(result.created, []);
  const config = JSON.parse(readFileSync(fixture.paths.configPath, "utf8")) as {
    schema_version: number;
    locale: string;
    custom: boolean;
  };
  assert.deepEqual(config, { schema_version: 1, locale: "en-US", custom: true });
  assert.deepEqual(readWorkspaceData(fixture.paths), dataBefore);
});

test("initProject reports no locale change when updating to the already stored locale", (t) => {
  const fixture = makeWorkspace({ locale: "en-US" });
  t.after(fixture.cleanup);
  const before = readFileSync(fixture.paths.configPath, "utf8");
  const result = requireOk(
    initProject(
      inputFor(fixture.root, {
        locale: "en-US",
        updateLocaleOnExisting: true,
      }),
    ),
  );
  assert.equal(result.localeChanged, false);
  assert.equal(result.alreadyInitialized, true);
  assert.equal(readFileSync(fixture.paths.configPath, "utf8"), before);
});

test("initProject reports the default locale source when the existing config has no locale", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  writeFileSync(fixture.paths.configPath, '{\n  "schema_version": 1\n}\n', "utf8");
  const before = readFileSync(fixture.paths.configPath, "utf8");
  const result = requireOk(initProject(inputFor(fixture.root)));
  assert.equal(result.locale, "es");
  assert.equal(result.activeLocale, "es");
  assert.equal(result.localeSource, "default");
  assert.equal(result.localeChanged, false);
  assert.equal(readFileSync(fixture.paths.configPath, "utf8"), before);
});

test("initProject persists an explicit es locale when the existing config has no stored locale", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  writeFileSync(fixture.paths.configPath, '{\n  "schema_version": 1\n}\n', "utf8");
  const dataBefore = readWorkspaceData(fixture.paths);
  const result = requireOk(
    initProject(
      inputFor(fixture.root, {
        locale: "es",
        updateLocaleOnExisting: true,
      }),
    ),
  );
  assert.equal(result.locale, "es");
  assert.equal(result.activeLocale, "es");
  assert.equal(result.localeSource, "flag");
  assert.equal(result.localeChanged, true);
  assert.equal(result.alreadyInitialized, true);
  assert.deepEqual(JSON.parse(readFileSync(fixture.paths.configPath, "utf8")), {
    schema_version: 1,
    locale: "es",
  });
  assert.deepEqual(readWorkspaceData(fixture.paths), dataBefore);
});

test("initProject does not rewrite an explicit stored es locale when updating to es", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  const before = readFileSync(fixture.paths.configPath, "utf8");
  const result = requireOk(
    initProject(
      inputFor(fixture.root, {
        locale: "es",
        updateLocaleOnExisting: true,
      }),
    ),
  );
  assert.equal(result.locale, "es");
  assert.equal(result.localeSource, "flag");
  assert.equal(result.localeChanged, false);
  assert.equal(result.alreadyInitialized, true);
  assert.equal(readFileSync(fixture.paths.configPath, "utf8"), before);
});

test("initProject uses resolved locale templates when filling missing files in an existing workspace", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  rmSync(fixture.paths.readmePath);
  const result = requireOk(initProject(inputFor(fixture.root, { envLocale: "en-US" })));
  assert.deepEqual(result.created, ["norma/README.md"]);
  assert.equal(result.locale, "es");
  assert.equal(result.activeLocale, "en-US");
  assert.equal(readFileSync(fixture.paths.readmePath, "utf8"), `${getMessages("en-US").templates.normaReadme()}\n`);
});

test("initProject surfaces invalid existing config without overwriting it", (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  t.after(fixture.cleanup);
  writeFileSync(fixture.paths.configPath, "{ broken", "utf8");
  const error = requireErr(initProject(inputFor(fixture.root, { locale: "en-US", updateLocaleOnExisting: true })));
  assert.equal(error.code, ERROR_CODES.invalidConfig);
  assert.equal(error.params["reason"], ERROR_REASONS.invalidJson);
  assert.equal(readFileSync(fixture.paths.configPath, "utf8"), "{ broken");
});
