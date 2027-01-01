import assert from "node:assert/strict";
import test from "node:test";

import { createCliWorkspace, makeCliWorkspace, parseJson, runNorma, seedRuleWithCli } from "./cli-helpers.ts";
import { cleanEnv } from "./helpers.ts";

function expectUsageError(result: ReturnType<typeof runNorma>): void {
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^Error \[uso\]: /u);
}

test("unknown commands, options, missing values and extra arguments exit with code 2", () => {
  const cases: readonly (readonly string[])[] = [
    [],
    ["bogus"],
    ["--bogus"],
    ["check", "--bogus"],
    ["check", "extra"],
    ["--lang"],
    ["--root"],
    ["search"],
    ["show"],
    ["context"],
    ["approve"],
    ["reject"],
    ["show", "REG-A", "extra"],
    ["review", "P-0001", "extra"],
    ["help", "one", "two"],
  ];
  for (const args of cases) {
    expectUsageError(runNorma(args));
  }
  const english = runNorma(["check", "extra", "--lang", "en-US"]);
  expectUsageError(english);
  assert.match(english.stderr, /Unexpected argument: extra/u);
});

test("commands reject unsupported --json, invalid values and conflicting flags with exit 2", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    const cases: readonly (readonly string[])[] = [
      ["init", "--json"],
      ["propose", "--id", "REG-X", "--owner", "Ventas", "--body", "x", "--json"],
      ["approve", "P-0001", "--by", "Ana", "--json"],
      ["reject", "P-0001", "--by", "Ana", "--json"],
      ["search", "foo", "--limit", "0"],
      ["search", "foo", "--limit", "51"],
      ["search", "foo", "--limit", "abc"],
      ["search", "foo", "--limit", "1.5"],
      ["context", "foo", "--limit", "0"],
      ["context", "foo", "--limit", "21"],
      ["list", "--status", "bogus"],
      ["review", "--status", "bogus"],
      ["propose", "--kind", "bogus", "--id", "REG-X"],
      ["show", "REG-A", "--raw", "--json"],
      ["propose", "--id", "REG-X", "--clear-relations", "--relation", "depends_on:REG-Y"],
      ["propose", "--id", "REG-X", "--body", "A", "--body-file", "b"],
      ["mcp", "--no-approve", "--read-only"],
    ];
    for (const args of cases) {
      expectUsageError(runNorma(args, { cwd: root }));
    }
    const englishLimit = runNorma(["search", "foo", "--limit", "0", "--lang", "en-US"], { cwd: root });
    assert.equal(englishLimit.status, 2);
    assert.equal(englishLimit.stdout, "");
    assert.match(englishLimit.stderr, /^Error \[uso\]: Invalid value for --limit: "0"\. Allowed values: 1-50\./u);
    const englishStatus = runNorma(["list", "--status", "bogus", "--lang", "en-US"], { cwd: root });
    assert.match(englishStatus.stderr, /^Error \[uso\]: Invalid value for --status: "bogus"\./u);
  } finally {
    fixture.cleanup();
  }
});

test("positional queries join words and honor the -- option terminator", () => {
  const fixture = createCliWorkspace("es");
  try {
    seedRuleWithCli(fixture.root, {
      id: "REG-DESC-001",
      title: "Descuento máximo por pedido",
      owner: "Ventas",
      body: "El descuento manual máximo es del 15 %.",
    });
    const json = runNorma(["search", "descuento", "manual", "--json"], { cwd: fixture.root });
    assert.equal(json.status, 0, json.stderr);
    const parsed = parseJson<{ readonly query: string; readonly results: readonly { readonly id: string }[] }>(
      json.stdout,
    );
    assert.equal(parsed.query, "descuento manual");
    assert.equal(parsed.results[0]?.id, "REG-DESC-001");
    const literalDash = runNorma(["search", "--", "--raro"], { cwd: fixture.root });
    assert.equal(literalDash.status, 0, literalDash.stderr);
    const searchJson = runNorma(["search", "--json", "--", "--raro"], { cwd: fixture.root });
    assert.equal(searchJson.status, 0, searchJson.stderr);
    const parsedDash = parseJson<{ readonly query: string; readonly not_found: boolean }>(searchJson.stdout);
    assert.equal(parsedDash.query, "--raro");
    assert.equal(parsedDash.not_found, true);
  } finally {
    fixture.cleanup();
  }
});

test("mcp starts the stdio server cleanly on closed stdin and validates its flags", () => {
  const fixture = createCliWorkspace("es");
  try {
    const spanish = runNorma(["mcp"], { cwd: fixture.root, input: "" });
    assert.equal(spanish.status, 0, spanish.stderr);
    assert.equal(spanish.stdout, "");
    assert.equal(spanish.stderr, "");
    const english = runNorma(["mcp", "--lang", "en-US"], { cwd: fixture.root, input: "" });
    assert.equal(english.status, 0, english.stderr);
    assert.equal(english.stdout, "");
    assert.equal(english.stderr, "");
    const readOnly = runNorma(["mcp", "--read-only"], { cwd: fixture.root, input: "" });
    assert.equal(readOnly.status, 0, readOnly.stderr);
    assert.equal(readOnly.stdout, "");
    assert.equal(readOnly.stderr, "");
    expectUsageError(runNorma(["mcp", "--bogus"], { cwd: fixture.root }));
    expectUsageError(runNorma(["mcp", "--no-approve", "--read-only"], { cwd: fixture.root }));
  } finally {
    fixture.cleanup();
  }
});

test("invalid --lang is a usage error while invalid NORMA_LANG warns and continues", () => {
  const fixture = createCliWorkspace("es");
  try {
    const invalidFlag = runNorma(["list", "--lang", "fr"], { cwd: fixture.root });
    assert.equal(invalidFlag.status, 2);
    assert.equal(invalidFlag.stdout, "");
    assert.match(invalidFlag.stderr, /^Error \[uso\]: Valor no soportado para --lang: "fr"\./u);
    const invalidEnv = runNorma(["list"], { cwd: fixture.root, env: cleanEnv({ NORMA_LANG: "fr" }) });
    assert.equal(invalidEnv.status, 0);
    assert.match(invalidEnv.stderr, /^Aviso: NORMA_LANG="fr" no está soportado; se usa el locale "es"\./u);
    assert.match(invalidEnv.stdout, /No hay reglas que mostrar\./u);
  } finally {
    fixture.cleanup();
  }
});

test("usage errors take precedence over a missing workspace", () => {
  const fixture = makeCliWorkspace();
  try {
    const cases: readonly (readonly string[])[] = [
      ["approve", "P-0001"],
      ["reject", "P-0001"],
      ["approve", "P-0001", "--by", "   "],
      ["search", "foo", "--limit", "0"],
      ["context", "foo", "--limit", "21"],
      ["list", "--status", "bogus"],
      ["review", "--status", "bogus"],
      ["propose", "--kind", "bogus", "--id", "REG-X"],
      ["propose", "--title", "X", "--owner", "Ventas", "--body", "x"],
      ["propose", "--id", "REG-X", "--body", "a", "--body-file", "b"],
      ["propose", "--id", "REG-X", "--clear-relations", "--relation", "depends_on:REG-Y"],
      ["show", "REG-A", "--raw", "--json"],
      ["mcp", "--no-approve", "--read-only"],
    ];
    for (const args of cases) {
      expectUsageError(runNorma(args, { cwd: fixture.root }));
    }
    const functional = runNorma(["list"], { cwd: fixture.root });
    assert.equal(functional.status, 1);
    assert.equal(functional.stdout, "");
    assert.match(functional.stderr, /^Error \[sin_proyecto\]: /u);
  } finally {
    fixture.cleanup();
  }
});
