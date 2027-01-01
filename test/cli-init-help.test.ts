import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import test from "node:test";

import {
  createCliWorkspace,
  fileExists,
  makeCliWorkspace,
  readText,
  runNorma,
  workspacePath,
  writeText,
} from "./cli-helpers.ts";

const COMMANDS = [
  "init",
  "check",
  "search",
  "show",
  "list",
  "context",
  "propose",
  "review",
  "approve",
  "reject",
  "mcp",
  "help",
];

test("init creates a localized workspace, is idempotent and honors --root and --no-agents", () => {
  const fixture = makeCliWorkspace();
  try {
    const nested = workspacePath(fixture.root, "nested");
    const created = runNorma(["init", "--lang", "en-US", "--root", "nested"], { cwd: fixture.root });
    assert.equal(created.status, 0, created.stderr);
    assert.equal(created.stdout.includes("Norma project initialized"), true);
    assert.match(readText(workspacePath(nested, "norma", "config.json")), /"locale": "en-US"/u);
    assert.match(readText(workspacePath(nested, "AGENTS.md")), /Business logic memory \(Norma\)/u);
    assert.match(readText(workspacePath(nested, "norma", "README.md")), /## Workflow/u);
    const agentsBefore = readText(workspacePath(nested, "AGENTS.md"));
    const again = runNorma(["init", "--root", nested], { cwd: fixture.root });
    assert.equal(again.status, 0, again.stderr);
    assert.equal(again.stdout.includes("already initialized"), true);
    assert.equal(readText(workspacePath(nested, "AGENTS.md")), agentsBefore);
    assert.equal(again.stdout.split("norma/config.json").length, 2);

    const other = workspacePath(fixture.root, "other");
    mkdirSync(other, { recursive: true });
    const withoutAgents = runNorma(["init", "--no-agents", "--lang", "es"], { cwd: other });
    assert.equal(withoutAgents.status, 0, withoutAgents.stderr);
    assert.equal(withoutAgents.stdout.includes("Proyecto Norma inicializado"), true);
    assert.match(readText(workspacePath(other, "norma", "config.json")), /"locale": "es"/u);
    assert.equal(fileExists(workspacePath(other, "AGENTS.md")), false);
    const reinit = runNorma(["init", "--lang", "en-US"], { cwd: other });
    assert.equal(reinit.status, 0, reinit.stderr);
    assert.match(readText(workspacePath(other, "norma", "config.json")), /"locale": "es"/u);
    assert.match(readText(workspacePath(other, "norma", "README.md")), /Flujo de trabajo/u);
  } finally {
    fixture.cleanup();
  }
});

test("help lists commands, global options and examples in es and en-US and supports command help", () => {
  for (const [locale, globalOptions, examples] of [
    ["es", "Opciones globales", "Ejemplos:"],
    ["en-US", "Global options", "Examples:"],
  ] as const) {
    const general = runNorma(["--help", "--lang", locale]);
    assert.equal(general.status, 0, general.stderr);
    assert.equal(general.stderr, "");
    assert.equal(general.stdout.includes(globalOptions), true);
    assert.equal(general.stdout.includes(examples), true);
    for (const flag of ["--root", "--lang", "--json", "--help", "--version"]) {
      assert.equal(general.stdout.includes(flag), true, `${locale}:${flag}`);
    }
    for (const command of COMMANDS) {
      assert.equal(new RegExp(`^  ${command}\\s`, "mu").test(general.stdout), true, `${locale}:${command}`);
    }
    const helpCommand = runNorma(["help", "check", "--lang", locale]);
    const flagHelp = runNorma(["check", "--help", "--lang", locale]);
    assert.equal(helpCommand.status, 0, helpCommand.stderr);
    assert.equal(flagHelp.status, 0, flagHelp.stderr);
    assert.equal(helpCommand.stdout, flagHelp.stdout);
    assert.equal(helpCommand.stdout.includes(locale === "es" ? "Uso: norma check" : "Usage: norma check"), true);
    const bareHelp = runNorma(["help", "--lang", locale]);
    assert.equal(bareHelp.status, 0, bareHelp.stderr);
    assert.equal(bareHelp.stdout.includes(globalOptions), true);
  }
});

test("command help does not run side effects and unknown help targets are usage errors", () => {
  const fixture = makeCliWorkspace();
  try {
    const initHelp = runNorma(["init", "--help"], { cwd: fixture.root });
    assert.equal(initHelp.status, 0, initHelp.stderr);
    assert.equal(initHelp.stdout.includes("Uso: norma init"), true);
    assert.equal(existsSync(workspacePath(fixture.root, "norma")), false);
    assert.equal(existsSync(workspacePath(fixture.root, "AGENTS.md")), false);
    const mcpHelp = runNorma(["mcp", "--help"], { cwd: fixture.root });
    assert.equal(mcpHelp.status, 0, mcpHelp.stderr);
    assert.equal(mcpHelp.stdout.includes("Uso: norma mcp"), true);
    const unknown = runNorma(["help", "unknown-command"], { cwd: fixture.root });
    assert.equal(unknown.status, 2);
    assert.equal(unknown.stdout, "");
    assert.match(unknown.stderr, /^Error \[uso\]: Comando desconocido: unknown-command\./u);
    const enHelp = runNorma(["help", "propose", "--lang", "en-US"], { cwd: fixture.root });
    assert.equal(enHelp.stdout.includes("Usage: norma propose"), true);
    assert.equal(enHelp.stdout.includes("--clear-relations"), true);
  } finally {
    fixture.cleanup();
  }
});

test("init under an invalid existing config reports config_invalida without writing", () => {
  const fixture = createCliWorkspace("es");
  try {
    const configPath = workspacePath(fixture.root, "norma", "config.json");
    writeText(configPath, "{not-json");
    const result = runNorma(["init"], { cwd: fixture.root });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^Error \[config_invalida\]:/u);
    assert.equal(readText(configPath), "{not-json");
  } finally {
    fixture.cleanup();
  }
});
