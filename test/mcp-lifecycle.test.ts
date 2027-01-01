import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { runNorma } from "./cli-helpers.ts";
import { createApprovedRule, readWorkspaceData } from "./f4-helpers.ts";
import { makeTempDir, makeWorkspace } from "./helpers.ts";
import {
  callToolError,
  callToolJson,
  callToolText,
  callTool,
  connectMcp,
  listToolDefinitions,
  listToolNames,
  toolText,
} from "./mcp-helpers.ts";

interface InitJson {
  readonly ok: boolean;
  readonly root: string;
  readonly created: readonly string[];
  readonly existing: readonly string[];
  readonly agents_updated: boolean;
  readonly locale: string;
  readonly message: string;
}

interface GetJson {
  readonly meta: { readonly id: string; readonly title: string; readonly status: string };
  readonly body: string;
  readonly path: string;
}

function readOptional(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

async function assertSecondInitIsIdempotent(session: Awaited<ReturnType<typeof connectMcp>>, root: string) {
  const configBefore = readOptional(join(root, "norma", "config.json"));
  const agentsBefore = readOptional(join(root, "AGENTS.md"));
  const readmeBefore = readOptional(join(root, "norma", "README.md"));
  const changesBefore = session.toolListChanges();
  const second = await callToolJson<InitJson>(session, "norma_init_project");
  assert.equal(second.locale, "en-US");
  assert.equal(second.agents_updated, false);
  assert.deepEqual(second.created, []);
  assert.ok(second.existing.includes("norma/config.json"));
  assert.equal(session.toolListChanges(), changesBefore);
  assert.equal(readOptional(join(root, "norma", "config.json")), configBefore);
  assert.equal(readOptional(join(root, "AGENTS.md")), agentsBefore);
  assert.equal(readOptional(join(root, "norma", "README.md")), readmeBefore);
}

test("server starts without project, shows only norma_init_project, and switches to full mode in the same session", async (t) => {
  const root = makeTempDir("norma-mcp-init-");
  const session = await connectMcp({ cwd: root });
  t.after(async () => {
    await session.close();
    rmSync(root, { recursive: true, force: true });
  });
  assert.match(session.client.getInstructions() ?? "", /memoria de lógica de negocio/u);
  assert.deepEqual(await listToolNames(session), ["norma_init_project"]);
  const missing = await callToolError(session, "norma_search_rules", { query: "descuento" });
  assert.match(missing, /^Error \[sin_proyecto\]:/u);
  assert.match(missing, /norma_init_project/u);
  const missingCheck = await callToolError(session, "norma_check");
  assert.match(missingCheck, /^Error \[sin_proyecto\]:/u);

  const changed = session.waitForToolListChange();
  const init = await callToolJson<InitJson>(session, "norma_init_project", { locale: "en-US" });
  await changed;
  assert.equal(init.ok, true);
  assert.equal(init.root, root);
  assert.equal(init.locale, "en-US");
  assert.equal(init.agents_updated, true);
  assert.ok(init.created.includes("norma/config.json"));
  assert.match(readFileSync(join(root, "norma", "config.json"), "utf8"), /"locale": "en-US"/u);
  assert.match(readFileSync(join(root, "AGENTS.md"), "utf8"), /Business logic memory/u);
  assert.match(readFileSync(join(root, "norma", "README.md"), "utf8"), /Business logic memory/u);
  assert.deepEqual(readdirSync(join(root, "norma", "rules")), []);
  assert.equal(readFileSync(join(root, "norma", "ledger.jsonl"), "utf8"), "");

  const tools = await listToolDefinitions(session);
  assert.equal(tools.length, 10);
  assert.equal(tools.find((tool) => tool.name === "norma_context")?.title, "Business context");
  const notFound = await callToolJson<{ readonly not_found: boolean; readonly message: string }>(
    session,
    "norma_search_rules",
    {
      query: "descuento",
    },
  );
  assert.equal(notFound.not_found, true);
  assert.match(notFound.message, /There are no rules in memory/u);
  const getError = await callToolError(session, "norma_get_rule", { rule_id: "REG-NOPE-001" });
  assert.match(getError, /^Error \[regla_no_encontrada\]: Rule not found: REG-NOPE-001\./u);

  await assertSecondInitIsIdempotent(session, root);
  assert.equal(session.stderr(), "");
});

test("norma_init_project on an existing workspace updates only config.locale and notifies on active language change", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(fixture.paths, "REG-KEEP-001", "Regla conservada", "Contenido conservado.");
  const before = readWorkspaceData(fixture.paths);
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const initialTools = await listToolDefinitions(session);
  assert.equal(initialTools.find((tool) => tool.name === "norma_context")?.title, "Contexto de negocio");

  const changed = session.waitForToolListChange();
  const updated = await callToolJson<InitJson>(session, "norma_init_project", { locale: "en-US" });
  await changed;
  assert.equal(updated.locale, "en-US");
  assert.match(updated.message, /^Norma project initialized\./u);
  assert.equal(updated.agents_updated, false);
  assert.equal(session.toolListChanges(), 1);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
  const config = JSON.parse(readFileSync(join(fixture.root, "norma", "config.json"), "utf8")) as {
    readonly locale: string;
  };
  assert.equal(config.locale, "en-US");
  const englishTools = await listToolDefinitions(session);
  assert.equal(englishTools.find((tool) => tool.name === "norma_context")?.title, "Business context");

  const unchanged = await callToolJson<InitJson>(session, "norma_init_project", { locale: "en-US" });
  assert.equal(unchanged.locale, "en-US");
  assert.equal(session.toolListChanges(), 1);
  const noLocale = await callToolJson<InitJson>(session, "norma_init_project", { agents: false });
  assert.equal(noLocale.locale, "en-US");
  assert.equal(noLocale.agents_updated, false);
  assert.equal(session.toolListChanges(), 1);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);

  const invalidLocale = await callToolError(session, "norma_init_project", { locale: "fr" });
  assert.match(invalidLocale, /^Error \[validacion\]:/u);
  assert.equal(JSON.parse(readFileSync(join(fixture.root, "norma", "config.json"), "utf8")).locale, "en-US");
  assert.equal(session.toolListChanges(), 1);
});

test("MCP locale follows --lang > NORMA_LANG > config.locale and warns on invalid NORMA_LANG", async (t) => {
  const fixture = makeWorkspace({ locale: "en-US" });
  const defaultSession = await connectMcp({ cwd: fixture.root });
  const flagSession = await connectMcp({ cwd: fixture.root, args: ["--lang", "es"] });
  const envSession = await connectMcp({ cwd: fixture.root, env: { NORMA_LANG: "es" } });
  const invalidEnvSession = await connectMcp({ cwd: fixture.root, env: { NORMA_LANG: "fr" } });
  t.after(async () => {
    await defaultSession.close();
    await flagSession.close();
    await envSession.close();
    await invalidEnvSession.close();
    fixture.cleanup();
  });
  assert.match(defaultSession.client.getInstructions() ?? "", /business logic memory/u);
  assert.equal((await listToolDefinitions(defaultSession))[0]?.title, "Business context");
  assert.match(flagSession.client.getInstructions() ?? "", /memoria de lógica de negocio/u);
  assert.equal((await listToolDefinitions(flagSession))[0]?.title, "Contexto de negocio");
  assert.match(envSession.client.getInstructions() ?? "", /memoria de lógica de negocio/u);
  assert.equal((await listToolDefinitions(envSession))[0]?.title, "Contexto de negocio");
  assert.match(invalidEnvSession.stderr(), /NORMA_LANG="fr"/u);
  assert.equal((await listToolDefinitions(invalidEnvSession))[0]?.title, "Business context");
});

test("workspace resolution is per call across child directories, --root, and NORMA_ROOT", async (t) => {
  const parent = makeWorkspace({ locale: "es" });
  const outside = makeTempDir("norma-mcp-outside-");
  createApprovedRule(parent.paths, "REG-RES-001", "Regla compartida", "Contenido compartido.");
  const child = join(parent.root, "services", "api");
  mkdirSync(child, { recursive: true });
  const childSession = await connectMcp({ cwd: child });
  const rootSession = await connectMcp({ cwd: outside, args: ["--root", parent.root] });
  const envSession = await connectMcp({ cwd: outside, env: { NORMA_ROOT: parent.root } });
  t.after(async () => {
    await childSession.close();
    await rootSession.close();
    await envSession.close();
    parent.cleanup();
    rmSync(outside, { recursive: true, force: true });
  });
  const childRule = await callToolJson<GetJson>(childSession, "norma_get_rule", { rule_id: "REG-RES-001" });
  assert.equal((await listToolNames(childSession)).length, 10);
  assert.equal(childRule.meta.id, "REG-RES-001");
  assert.equal(childRule.body, "Contenido compartido.");
  const rootRule = await callToolJson<GetJson>(rootSession, "norma_get_rule", { rule_id: "REG-RES-001" });
  assert.equal((await listToolNames(rootSession)).length, 10);
  assert.equal(rootRule.meta.id, "REG-RES-001");
  assert.equal(rootRule.body, "Contenido compartido.");
  const envRule = await callToolJson<GetJson>(envSession, "norma_get_rule", { rule_id: "REG-RES-001" });
  assert.equal((await listToolNames(envSession)).length, 10);
  assert.equal(envRule.meta.id, "REG-RES-001");
  assert.equal(envRule.body, "Contenido compartido.");
});

test("workspace initialized externally is detected without restarting the MCP session", async (t) => {
  const empty = makeTempDir("norma-mcp-external-");
  const externalSession = await connectMcp({ cwd: empty });
  t.after(async () => {
    await externalSession.close();
    rmSync(empty, { recursive: true, force: true });
  });
  assert.deepEqual(await listToolNames(externalSession), ["norma_init_project"]);
  const cliInit = runNorma(["init", "--lang", "en-US"], { cwd: empty });
  assert.equal(cliInit.status, 0, cliInit.stderr);
  const toolsAfter = await listToolDefinitions(externalSession);
  assert.equal(toolsAfter.length, 10);
  assert.equal(toolsAfter.find((tool) => tool.name === "norma_context")?.title, "Business context");
  const created = await callToolJson<{ readonly proposal_id: string; readonly file: string }>(
    externalSession,
    "norma_propose_change",
    {
      kind: "create",
      rule_id: "REG-EXT-001",
      title: "Regla externa",
      owner: "Ventas",
      body: "Creada tras inicializar por CLI.",
    },
  );
  assert.equal(created.proposal_id, "P-0001");
  assert.equal(created.file, "norma/proposals/P-0001.md");
  assert.ok(existsSync(join(empty, "norma", "proposals", "P-0001.md")));
});

test("AGENTS.md is untouched when norma_init_project receives agents: false", async (t) => {
  const root = makeTempDir("norma-mcp-noagents-");
  const session = await connectMcp({ cwd: root });
  t.after(async () => {
    await session.close();
    rmSync(root, { recursive: true, force: true });
  });
  const created = await callToolJson<InitJson>(session, "norma_init_project", { agents: false, locale: "es" });
  assert.equal(created.agents_updated, false);
  assert.equal(existsSync(join(root, "AGENTS.md")), false);
  assert.equal(existsSync(join(root, "norma", "config.json")), true);
  const text = await callToolText(session, "norma_check");
  assert.equal(JSON.parse(text).ok, true);
});

test("config.json corruption makes non-check tools fail while check reports config_invalida", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  writeFileSync(join(fixture.root, "norma", "config.json"), "{ broken", "utf8");
  const searchError = await callToolError(session, "norma_search_rules", { query: "factura" });
  assert.match(searchError, /^Error \[config_invalida\]:/u);
  const checkResult = await callTool(session, "norma_check");
  assert.equal(checkResult.isError, false);
  const report = JSON.parse(toolText(checkResult)) as {
    readonly ok: boolean;
    readonly errors: readonly { readonly code: string }[];
  };
  assert.equal(report.ok, false);
  assert.equal(report.errors[0]?.code, "config_invalida");
});
