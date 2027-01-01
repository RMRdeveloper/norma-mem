import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { AGENTS_MARKERS } from "#core/types.ts";

import { createCliWorkspace, jsonShape, makeCliWorkspace, parseJson, runNorma } from "./cli-helpers.ts";
import { createApprovedRule } from "./f4-helpers.ts";
import { mcpCheckReport, runCliCheckJson, type CheckReportJson, withMcp } from "./f7-helpers.ts";
import { cleanEnv, makeTempDir, makeWorkspace } from "./helpers.ts";
import { callToolError, callToolJson, listToolDefinitions, type McpConnectOptions } from "./mcp-helpers.ts";

type Locale = "es" | "en-US";

function configPath(root: string): string {
  return join(root, "norma", "config.json");
}

export async function assertTemplatesMatchAcrossAdapters(locale: Locale): Promise<void> {
  const cliRoot = makeTempDir("norma-i18n-cli-");
  const mcpRoot = makeTempDir("norma-i18n-mcp-");
  try {
    const initialized = runNorma(["init", "--lang", locale], { cwd: cliRoot });
    assert.equal(initialized.status, 0, initialized.stderr);
    assert.equal(initialized.stderr, "");
    await withMcp({ cwd: mcpRoot }, async (session) => {
      const result = await callToolJson<{ readonly ok: boolean; readonly locale: string; readonly message: string }>(
        session,
        "norma_init_project",
        { locale },
      );
      assert.equal(result.ok, true);
      assert.equal(result.locale, locale);
      assert.match(
        result.message,
        locale === "es" ? /^Proyecto Norma inicializado\./u : /^Norma project initialized\./u,
      );
    });
    for (const relativePath of ["AGENTS.md", "norma/README.md", "norma/config.json"]) {
      assert.equal(
        readFileSync(join(cliRoot, relativePath), "utf8"),
        readFileSync(join(mcpRoot, relativePath), "utf8"),
        `${locale}:${relativePath}`,
      );
    }
    const agents = readFileSync(join(cliRoot, "AGENTS.md"), "utf8");
    const readme = readFileSync(join(cliRoot, "norma", "README.md"), "utf8");
    assert.equal(agents.split(AGENTS_MARKERS.start).length, 2);
    assert.equal(agents.split(AGENTS_MARKERS.end).length, 2);
    assert.equal(readme.trim().length > 0, true);
    assert.match(agents, locale === "es" ? /Antes de definir cualquier desarrollo/u : /Before defining/u);
    assert.match(readme, locale === "es" ? /Flujo de trabajo/u : /Workflow/u);
    assert.equal(parseJson<{ readonly locale: string }>(readFileSync(configPath(cliRoot), "utf8")).locale, locale);
    assert.equal(existsSync(join(cliRoot, "norma", "rules")), true);
    assert.equal(existsSync(join(cliRoot, "norma", "proposals")), true);
  } finally {
    rmSync(cliRoot, { recursive: true, force: true });
    rmSync(mcpRoot, { recursive: true, force: true });
  }
}

export function assertInvalidLangUsage(): void {
  const fixture = makeCliWorkspace();
  try {
    const spanish = runNorma(["list", "--lang", "fr"], { cwd: fixture.root });
    assert.equal(spanish.status, 2);
    assert.equal(spanish.stdout, "");
    assert.match(spanish.stderr, /^Error \[uso\]: Valor no soportado para --lang: "fr"\. Usa uno de: es, en-US\.\n$/u);
    const english = runNorma(["list", "--lang", "fr"], {
      cwd: fixture.root,
      env: cleanEnv({ NORMA_LANG: "en-US" }),
    });
    assert.equal(english.status, 2);
    assert.equal(english.stdout, "");
    assert.match(english.stderr, /^Error \[uso\]: Unsupported value for --lang: "fr"\. Use one of: es, en-US\.\n$/u);
    const mcp = runNorma(["mcp", "--lang", "fr"], { cwd: fixture.root, input: "" });
    assert.equal(mcp.status, 2);
    assert.equal(mcp.stdout, "");
    assert.match(mcp.stderr, /^Error \[uso\]: .*--lang/u);
    const init = runNorma(["init", "--lang", "fr"], { cwd: fixture.root });
    assert.equal(init.status, 2);
    assert.equal(init.stdout, "");
    assert.match(init.stderr, /^Error \[uso\]:/u);
    assert.equal(existsSync(join(fixture.root, "norma")), false);
  } finally {
    fixture.cleanup();
  }
}

interface InvalidConfigReports {
  readonly spanish: CheckReportJson;
  readonly english: CheckReportJson;
}

function assertInvalidConfigCli(root: string): InvalidConfigReports {
  const spanishShow = runNorma(["show", "REG-I18N-001", "--lang", "es"], { cwd: root });
  assert.equal(spanishShow.status, 1);
  assert.equal(spanishShow.stdout, "");
  assert.match(
    spanishShow.stderr,
    /^Error \[config_invalida\]: La configuración de norma\/config\.json no es válida: locale no soportado "fr"\./u,
  );
  const englishShow = runNorma(["show", "REG-I18N-001", "--lang", "en-US"], { cwd: root });
  assert.equal(englishShow.status, 1);
  assert.equal(englishShow.stdout, "");
  assert.match(
    englishShow.stderr,
    /^Error \[config_invalida\]: The norma\/config\.json configuration is invalid: unsupported locale "fr"\./u,
  );
  const spanishCheck = runCliCheckJson(root, { args: ["--lang", "es"] });
  const englishCheck = runCliCheckJson(root, { args: ["--lang", "en-US"] });
  assert.equal(spanishCheck.report.ok, false);
  assert.deepEqual(jsonShape(englishCheck.report), jsonShape(spanishCheck.report));
  assert.deepEqual(
    englishCheck.report.errors.map((issue) => issue.code),
    spanishCheck.report.errors.map((issue) => issue.code),
  );
  assert.equal(spanishCheck.report.errors[0]?.code, "config_invalida");
  assert.match(spanishCheck.report.errors[0]?.message ?? "", /La configuración de norma\/config\.json/u);
  assert.match(englishCheck.report.errors[0]?.message ?? "", /The norma\/config\.json configuration is invalid/u);
  return { spanish: spanishCheck.report, english: englishCheck.report };
}

async function assertInvalidConfigMcp(root: string, reports: InvalidConfigReports): Promise<void> {
  await withMcp({ cwd: root, args: ["--lang", "es"] }, async (session) => {
    const error = await callToolError(session, "norma_search_rules", { query: "factura" });
    assert.match(error, /^Error \[config_invalida\]: La configuración de norma\/config\.json/u);
    const report = await mcpCheckReport(session);
    assert.deepEqual(jsonShape(report), jsonShape(reports.spanish));
    assert.deepEqual(report.errors, reports.spanish.errors);
  });
  await withMcp({ cwd: root, args: ["--lang", "en-US"] }, async (session) => {
    const error = await callToolError(session, "norma_search_rules", { query: "factura" });
    assert.match(error, /^Error \[config_invalida\]: The norma\/config\.json configuration is invalid/u);
    const report = await mcpCheckReport(session);
    assert.deepEqual(jsonShape(report), jsonShape(reports.english));
    assert.deepEqual(report.errors, reports.english.errors);
    assert.notEqual(report.errors[0]?.message, reports.spanish.errors[0]?.message);
  });
}

export async function assertInvalidConfigLocale(): Promise<void> {
  const fixture = makeCliWorkspace();
  try {
    const initialized = runNorma(["init", "--lang", "es"], { cwd: fixture.root });
    assert.equal(initialized.status, 0, initialized.stderr);
    writeFileSync(configPath(fixture.root), `${JSON.stringify({ schema_version: 1, locale: "fr" })}\n`, "utf8");
    const reports = assertInvalidConfigCli(fixture.root);
    await assertInvalidConfigMcp(fixture.root, reports);
    assert.equal(readFileSync(configPath(fixture.root), "utf8").includes('"fr"'), true);
  } finally {
    fixture.cleanup();
  }
}

function assertInvalidEnvCli(spanishRoot: string, englishRoot: string): void {
  const spanish = runNorma(["list", "--json"], { cwd: spanishRoot, env: cleanEnv({ NORMA_LANG: "fr" }) });
  assert.equal(spanish.status, 0, spanish.stderr);
  assert.equal(spanish.stderr, 'Aviso: NORMA_LANG="fr" no está soportado; se usa el locale "es".\n');
  assert.deepEqual(parseJson<{ readonly total: number }>(spanish.stdout).total, 0);
  const english = runNorma(["list", "--json"], { cwd: englishRoot, env: cleanEnv({ NORMA_LANG: "fr" }) });
  assert.equal(english.status, 0, english.stderr);
  assert.equal(english.stderr, 'Warning: NORMA_LANG="fr" is not supported; using locale "en-US".\n');
  assert.deepEqual(parseJson<{ readonly total: number }>(english.stdout).total, 0);
}

async function assertInvalidEnvMcp(spanishRoot: string, englishRoot: string): Promise<void> {
  await withMcp({ cwd: spanishRoot, env: { NORMA_LANG: "fr" } }, async (session) => {
    const tools = await listToolDefinitions(session);
    assert.equal(tools.find((tool) => tool.name === "norma_context")?.title, "Contexto de negocio");
    assert.equal(session.stderr(), 'Aviso: NORMA_LANG="fr" no está soportado; se usa el locale "es".\n');
  });
  await withMcp({ cwd: englishRoot, env: { NORMA_LANG: "fr" } }, async (session) => {
    const tools = await listToolDefinitions(session);
    assert.equal(tools.find((tool) => tool.name === "norma_context")?.title, "Business context");
    assert.equal(session.stderr(), 'Warning: NORMA_LANG="fr" is not supported; using locale "en-US".\n');
  });
}

export async function assertInvalidEnvLocale(): Promise<void> {
  const spanish = createCliWorkspace("es");
  const english = createCliWorkspace("en-US");
  try {
    assertInvalidEnvCli(spanish.root, english.root);
    await assertInvalidEnvMcp(spanish.root, english.root);
  } finally {
    spanish.cleanup();
    english.cleanup();
  }
}

function assertCliLocalePrecedence(root: string): void {
  const spanishDefault = runNorma(["show", "REG-I18N-PREC-001"], { cwd: root });
  assert.equal(spanishDefault.status, 0, spanishDefault.stderr);
  assert.equal(spanishDefault.stderr, "");
  assert.equal(spanishDefault.stdout.includes("Status: active"), true);
  const envShow = runNorma(["show", "REG-I18N-PREC-001"], { cwd: root, env: cleanEnv({ NORMA_LANG: "es" }) });
  assert.equal(envShow.status, 0, envShow.stderr);
  assert.equal(envShow.stderr, "");
  assert.equal(envShow.stdout.includes("Estado: activa"), true);
  const flagShow = runNorma(["show", "REG-I18N-PREC-001", "--lang", "es"], {
    cwd: root,
    env: cleanEnv({ NORMA_LANG: "en-US" }),
  });
  assert.equal(flagShow.status, 0, flagShow.stderr);
  assert.equal(flagShow.stderr, "");
  assert.equal(flagShow.stdout.includes("Estado: activa"), true);
}

function contextTitle(options: McpConnectOptions): Promise<string | undefined> {
  return withMcp(options, async (session) => {
    const tools = await listToolDefinitions(session);
    return tools.find((tool) => tool.name === "norma_context")?.title;
  });
}

async function assertMcpLocalePrecedence(root: string): Promise<void> {
  assert.equal(await contextTitle({ cwd: root }), "Business context");
  assert.equal(await contextTitle({ cwd: root, env: { NORMA_LANG: "es" } }), "Contexto de negocio");
  assert.equal(
    await contextTitle({ cwd: root, args: ["--lang", "es"], env: { NORMA_LANG: "en-US" } }),
    "Contexto de negocio",
  );
}

export async function assertLocalePrecedence(): Promise<void> {
  const fixture = makeWorkspace({ locale: "en-US" });
  try {
    createApprovedRule(fixture.paths, "REG-I18N-PREC-001", "Precedence rule", "Content stays intact.");
    assertCliLocalePrecedence(fixture.root);
    await assertMcpLocalePrecedence(fixture.root);
  } finally {
    fixture.cleanup();
  }
}
