import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import test from "node:test";

import {
  SRC_DIR,
  importViolations,
  readSourceUnits,
  resolveInternalImport,
  type Layer,
  type SourceUnit,
} from "./architecture-helpers.ts";

function unitsInLayer(units: readonly SourceUnit[], layer: Layer): readonly SourceUnit[] {
  return units.filter((unit) => unit.layer === layer);
}

function importedRelativePaths(unit: SourceUnit): readonly string[] {
  return unit.imports.flatMap((specifier) => {
    const target = resolveInternalImport(unit.path, specifier);
    return target === undefined ? [] : [relative(SRC_DIR, target).split(sep).join("/")];
  });
}

test("node:fs is only imported by config.ts and store.ts inside src", () => {
  const offenders = readSourceUnits()
    .filter((unit) => unit.imports.some((specifier) => /^(node:)?fs(\/|$)/u.test(specifier)))
    .map((unit) => unit.relativePath);
  assert.deepEqual(offenders, ["core/config.ts", "core/store.ts"]);
});

test("source imports satisfy the documented dependency matrix with one composition root", () => {
  const violations = importViolations(readSourceUnits());
  assert.deepEqual(
    violations.map((violation) => `${violation.file}: ${violation.specifier} (${violation.reason})`),
    [],
  );
  const mainUnits = readSourceUnits().filter((unit) => unit.relativePath === "main.ts");
  assert.equal(mainUnits.length, 1);
  assert.deepEqual(mainUnits[0]?.imports.toSorted(), ["#cli/process.ts", "#mcp"]);
  assert.equal(existsSync(join(SRC_DIR, "cli.ts")), false);
});

test("core modules do not import i18n and i18n does not import fs, store or adapters", () => {
  const units = readSourceUnits();
  const coreOffenders = units
    .filter((unit) => unit.relativePath.startsWith("core/"))
    .filter((unit) => unit.source.includes("#i18n/"))
    .map((unit) => unit.relativePath);
  assert.deepEqual(coreOffenders, []);

  const i18nOffenders = units
    .filter((unit) => unit.layer === "i18n")
    .filter(
      (unit) =>
        unit.imports.some((specifier) =>
          /^(node:)?fs(\/|$)|^node:path$|^#core\/(store|config|deps)\.ts$|^#(cli|mcp)/u.test(specifier),
        ) || unit.source.includes("node:fs"),
    )
    .map((unit) => unit.relativePath);
  assert.deepEqual(i18nOffenders, []);
});

test("the context messages port lives in core and is consumed by context.ts and i18n", () => {
  const messagesSource = readFileSync(join(SRC_DIR, "core", "messages.ts"), "utf8");
  assert.equal(messagesSource.includes("export interface ContextMessages"), true);
  assert.equal(messagesSource.includes("export interface SearchMessages"), true);

  const contextSource = readFileSync(join(SRC_DIR, "core", "context.ts"), "utf8");
  assert.equal(contextSource.includes('from "#core/messages.ts"'), true);

  const i18nTypesSource = readFileSync(join(SRC_DIR, "i18n", "types.ts"), "utf8");
  assert.equal(i18nTypesSource.includes('from "#core/messages.ts"'), true);
});

test("workspace layout constants are defined once in core/layout.ts and reused by config.ts and ids.ts", () => {
  const layoutSource = readFileSync(join(SRC_DIR, "core", "layout.ts"), "utf8");
  assert.match(layoutSource, /normaDir: "norma"/u);
  assert.match(layoutSource, /rulesDir: "rules"/u);
  assert.match(layoutSource, /proposalsDir: "proposals"/u);
  assert.match(layoutSource, /ledgerFile: "ledger\.jsonl"/u);

  const configSource = readFileSync(join(SRC_DIR, "core", "config.ts"), "utf8");
  assert.equal(configSource.includes('from "#core/layout.ts"'), true);
  assert.equal(configSource.includes("NORMA_DIR_NAME"), false);
  assert.equal(configSource.includes("RULES_DIR_NAME"), false);

  const idsSource = readFileSync(join(SRC_DIR, "core", "ids.ts"), "utf8");
  assert.equal(idsSource.includes('from "#core/layout.ts"'), true);
  assert.equal(idsSource.includes("norma/rules"), false);
});

test("pure core modules keep their required set and do not import application, infrastructure or i18n", () => {
  const units = readSourceUnits();
  const pureFiles = unitsInLayer(units, "core-pure");
  const pureNames = new Set(pureFiles.map((unit) => basename(unit.relativePath)));
  for (const required of [
    "text.ts",
    "stopwords.ts",
    "search.ts",
    "ledger.ts",
    "messages.ts",
    "layout.ts",
    "rules.ts",
  ]) {
    assert.equal(pureNames.has(required), true, required);
  }
  assert.equal(pureNames.has("queries.ts"), false);
  const applicationNames = new Set(unitsInLayer(units, "core-app").map((unit) => basename(unit.relativePath)));
  assert.equal(applicationNames.has("queries.ts"), true);
  const offenders = pureFiles
    .filter((unit) => {
      const source = unit.source;
      return (
        source.includes("#core/store.ts") ||
        source.includes("#core/config.ts") ||
        source.includes("#core/deps.ts") ||
        source.includes("#i18n/") ||
        source.includes("node:fs") ||
        source.includes("node:path")
      );
    })
    .map((unit) => unit.relativePath);
  assert.deepEqual(offenders, []);
});

test("MCP adapter modules do not access the filesystem or import CLI modules", () => {
  const mcpFiles = readSourceUnits().filter((unit) => unit.layer === "mcp");
  const offenders = mcpFiles
    .filter((unit) => {
      const targets = importedRelativePaths(unit);
      return (
        unit.imports.some((specifier) => /^(node:)?fs(\/|$)/u.test(specifier)) ||
        targets.some((target) => target.startsWith("cli/") || target === "main.ts")
      );
    })
    .map((unit) => unit.relativePath);
  assert.deepEqual(offenders, []);
});

test("CLI adapter modules do not access the filesystem or import MCP modules", () => {
  const cliFiles = readSourceUnits().filter((unit) => unit.layer === "cli");
  const offenders = cliFiles
    .filter((unit) => {
      const targets = importedRelativePaths(unit);
      return (
        unit.imports.some((specifier) => /^(node:)?fs(\/|$)/u.test(specifier)) ||
        targets.some((target) => target.startsWith("mcp/") || target === "mcp.ts" || target === "main.ts")
      );
    })
    .map((unit) => unit.relativePath);
  assert.deepEqual(offenders, []);
});

test("MCP tool names and profiles are declared once in the core contract", () => {
  const contractSource = readFileSync(join(SRC_DIR, "core", "mcp-contract.ts"), "utf8");
  for (const tool of [
    "norma_init_project",
    "norma_context",
    "norma_search_rules",
    "norma_get_rule",
    "norma_list_rules",
    "norma_list_proposals",
  ]) {
    assert.equal(contractSource.includes(`"${tool}"`), true, tool);
  }
  for (const tool of [
    "norma_review_proposal",
    "norma_propose_change",
    "norma_approve_proposal",
    "norma_reject_proposal",
    "norma_check",
  ]) {
    assert.equal(contractSource.includes(`"${tool}"`), true, tool);
  }
  assert.match(contractSource, /"no-approve"/u);
  assert.match(contractSource, /"read-only"/u);
});

const FORBIDDEN_SYNTAX: readonly (readonly [string, RegExp])[] = [
  ["any type", /\bany\b/u],
  ["enum declaration", /\benum\s+[A-Za-z_$]/u],
  ["namespace declaration", /\bnamespace\s+[A-Za-z_$]/u],
  ["default export", /\bexport\s+default\b/u],
  ["unsafe double cast", /\bas\s+unknown\s+as\b/u],
  ["console call", /\bconsole\s*\./u],
  ["require call", /\brequire\s*\(/u],
];

test("source files avoid any, enum, namespace, default exports, unsafe casts and console", () => {
  const offenders: string[] = [];
  for (const unit of readSourceUnits()) {
    for (const [label, pattern] of FORBIDDEN_SYNTAX) {
      if (pattern.test(unit.code)) {
        offenders.push(`${unit.relativePath}: ${label}`);
      }
    }
    if (/@ts-(ignore|expect-error|nocheck)/u.test(unit.source)) {
      offenders.push(`${unit.relativePath}: typescript suppression`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("time and randomness are injected in core; only deps.ts and the file lock in store.ts read the clock", () => {
  const pattern = /\bDate\.now\s*\(|\bnew\s+Date\s*\(\s*\)|\bMath\.random\s*\(/u;
  const offenders = readSourceUnits()
    .filter((unit) => !["core/deps.ts", "core/store.ts"].includes(unit.relativePath))
    .filter((unit) => unit.layer !== "cli" && unit.layer !== "mcp" && unit.layer !== "main")
    .filter((unit) => pattern.test(unit.code))
    .map((unit) => unit.relativePath);
  assert.deepEqual(offenders, []);
});

test("CLI and MCP adapters delegate catalog queries and listing to core use cases", () => {
  const units = readSourceUnits();
  const adapters = units.filter((unit) => unit.layer === "cli" || unit.layer === "mcp");
  const offenders: string[] = [];
  for (const unit of adapters) {
    for (const symbol of ["loadSnapshot", "searchRules", "parseRule", "listRuleFiles", "compareRuleIds", "toSorted"]) {
      if (new RegExp(`\\b${symbol}\\b`, "u").test(unit.code)) {
        offenders.push(`${unit.relativePath}: ${symbol}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
  for (const queryFile of ["cli/commands/query.ts", "mcp/tools/query.ts"]) {
    const unit = units.find((candidate) => candidate.relativePath === queryFile);
    assert.ok(unit !== undefined, queryFile);
    assert.equal(unit.imports.includes("#core/queries.ts"), true, queryFile);
  }
  const review = units.find((candidate) => candidate.relativePath === "cli/commands/review.ts");
  assert.equal(review?.code.includes("listAllProposals"), true);
  const init = units.find((candidate) => candidate.relativePath === "cli/commands/init.ts");
  assert.equal(init?.code.includes("resolveStartDirectory"), true);
  assert.equal(init?.imports.includes("node:path"), false);
});
