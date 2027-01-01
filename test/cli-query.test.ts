import assert from "node:assert/strict";
import test from "node:test";

import {
  createCliWorkspace,
  parseJson,
  readText,
  runNorma,
  seedRuleWithCli,
  workspacePath,
  writeText,
} from "./cli-helpers.ts";

interface SearchJson {
  readonly query: string;
  readonly results: readonly { readonly id: string }[];
  readonly not_found: boolean;
}

interface ContextJson {
  readonly task: string;
  readonly results: readonly { readonly id: string }[];
  readonly not_found: boolean;
  readonly markdown: string;
}

interface ListJson {
  readonly total: number;
  readonly rules: readonly { readonly id: string }[];
}

interface CheckJson {
  readonly ok: boolean;
  readonly errors: readonly { readonly code: string; readonly message: string; readonly file?: string }[];
  readonly warnings: readonly unknown[];
}

function expectSuccess(result: ReturnType<typeof runNorma>): string {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function expectCheckFailureJson(result: ReturnType<typeof runNorma>): string {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, "");
  return result.stdout;
}

function seedTwoDiscountRules(root: string): void {
  seedRuleWithCli(root, {
    id: "REG-DESC-002",
    title: "Descuento anual",
    owner: "Ventas",
    body: "El descuento anual se aplica una vez al año.",
  });
  seedRuleWithCli(root, {
    id: "REG-DESC-001",
    title: "Descuento máximo por pedido",
    owner: "Ventas",
    body: "El descuento manual máximo es del 15 %.",
  });
}

function assertShowJson(json: Record<string, unknown>): void {
  assert.deepEqual(Object.keys(json), [
    "id",
    "title",
    "status",
    "version",
    "owner",
    "tags",
    "scope",
    "relations",
    "source",
    "updated_at",
    "approved_by",
    "body",
    "path",
  ]);
  assert.equal(json["id"], "REG-DESC-001");
  assert.equal(json["title"], "Descuento máximo por pedido");
  assert.equal(json["status"], "active");
  assert.equal(json["version"], 1);
  assert.equal(json["owner"], "Ventas");
  assert.deepEqual(json["tags"], ["descuentos", "ventas"]);
  assert.deepEqual(json["scope"], ["ventas"]);
  assert.deepEqual(json["relations"], []);
  assert.equal(json["source"], null);
  assert.equal(json["approved_by"], "Ana Pérez");
  assert.equal(json["body"], "El descuento manual máximo es del 15 %.");
  assert.equal(json["path"], "norma/rules/REG-DESC-001.md");
}

function seedShowRule(root: string): void {
  seedRuleWithCli(root, {
    id: "REG-DESC-001",
    title: "Descuento máximo por pedido",
    owner: "Ventas",
    tags: "descuentos,ventas",
    scope: "ventas",
    body: "El descuento manual máximo es del 15 %.",
  });
}

test("show prints raw file bytes and full JSON metadata", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    seedShowRule(root);
    const filePath = workspacePath(root, "norma", "rules", "REG-DESC-001.md");
    const raw = runNorma(["show", "REG-DESC-001", "--raw"], { cwd: root });
    assert.equal(raw.status, 0, raw.stderr);
    assert.equal(raw.stderr, "");
    assert.equal(raw.stdout, readText(filePath));
    const json = parseJson<Record<string, unknown>>(
      expectSuccess(runNorma(["show", "REG-DESC-001", "--json"], { cwd: root })),
    );
    assertShowJson(json);
  } finally {
    fixture.cleanup();
  }
});

test("show reports missing rules with regla_no_encontrada in human and JSON modes", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    const missing = runNorma(["show", "REG-MISSING"], { cwd: root });
    assert.equal(missing.status, 1);
    assert.equal(missing.stdout, "");
    assert.match(missing.stderr, /^Error \[regla_no_encontrada\]: Regla no encontrada: REG-MISSING\./u);
    const missingJson = runNorma(["show", "REG-MISSING", "--json"], { cwd: root });
    assert.equal(missingJson.status, 1);
    assert.equal(missingJson.stdout, "");
    assert.match(missingJson.stderr, /^Error \[regla_no_encontrada\]: /u);
  } finally {
    fixture.cleanup();
  }
});

test("search and context return structured not_found results, human formats and limits", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    seedTwoDiscountRules(root);
    const searchEmpty = parseJson<SearchJson>(
      expectSuccess(runNorma(["search", "inexistente", "--json"], { cwd: root })),
    );
    assert.deepEqual(searchEmpty, { query: "inexistente", results: [], not_found: true });
    const searchEmptyHuman = expectSuccess(runNorma(["search", "inexistente"], { cwd: root }));
    assert.match(searchEmptyHuman, /No hay reglas en la memoria para esta consulta/u);
    const searchEmptyEnglish = expectSuccess(runNorma(["search", "inexistente", "--lang", "en-US"], { cwd: root }));
    assert.match(searchEmptyEnglish, /There are no rules in memory for this query/u);
    const search = parseJson<SearchJson>(
      expectSuccess(runNorma(["search", "descuento", "--limit", "1", "--json"], { cwd: root })),
    );
    assert.equal(search.not_found, false);
    assert.equal(search.results.length, 1);
    const searchHuman = expectSuccess(runNorma(["search", "descuento"], { cwd: root }));
    assert.match(searchHuman, /^REG-DESC-00[12]  v1  \[activa\]  Descuento /mu);
    assert.match(searchHuman, /\n  El descuento /u);

    const contextEmpty = parseJson<ContextJson>(
      expectSuccess(runNorma(["context", "inexistente", "--json"], { cwd: root })),
    );
    assert.equal(contextEmpty.task, "inexistente");
    assert.deepEqual(contextEmpty.results, []);
    assert.equal(contextEmpty.not_found, true);
    assert.equal(contextEmpty.markdown.includes("No hay reglas en la memoria para esta tarea"), true);
    const contextHuman = runNorma(["context", "inexistente"], { cwd: root });
    assert.equal(contextHuman.status, 0, contextHuman.stderr);
    assert.equal(contextHuman.stdout, `${contextEmpty.markdown}\n`);
    const contextLimited = parseJson<ContextJson>(
      expectSuccess(runNorma(["context", "descuento", "--limit", "1", "--json"], { cwd: root })),
    );
    assert.equal(contextLimited.not_found, false);
    assert.equal(contextLimited.results.length, 1);
    const list = parseJson<ListJson>(expectSuccess(runNorma(["list", "--json"], { cwd: root })));
    assert.equal(list.total, 2);
    assert.deepEqual(
      list.rules.map((rule) => rule.id),
      ["REG-DESC-001", "REG-DESC-002"],
    );
    const listHuman = expectSuccess(runNorma(["list"], { cwd: root }));
    assert.match(listHuman, /^REG-DESC-001  v1  \[activa\]  Descuento máximo por pedido — Ventas/mu);
  } finally {
    fixture.cleanup();
  }
});

test("check reports induced drift with exit 1, localized messages and leaves files untouched", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    seedRuleWithCli(root, {
      id: "REG-DESC-001",
      title: "Descuento máximo por pedido",
      owner: "Ventas",
      body: "El descuento manual máximo es del 15 %.",
    });
    const rulePath = workspacePath(root, "norma", "rules", "REG-DESC-001.md");
    const ledgerPath = workspacePath(root, "norma", "ledger.jsonl");
    writeText(rulePath, `${readText(rulePath)}\nCambio manual no aprobado.`);
    const ruleBefore = readText(rulePath);
    const ledgerBefore = readText(ledgerPath);
    const human = runNorma(["check"], { cwd: root });
    assert.equal(human.status, 1);
    assert.equal(human.stderr, "");
    assert.match(human.stdout, /^ERROR \[regla_alterada\] norma\/rules\/REG-DESC-001\.md: /mu);
    assert.match(human.stdout, /Estadísticas: reglas 1 \(activas 1, deprecadas 0\)/u);
    const jsonEs = parseJson<CheckJson>(expectCheckFailureJson(runNorma(["check", "--json"], { cwd: root })));
    assert.equal(jsonEs.ok, false);
    assert.equal(jsonEs.errors[0]?.code, "regla_alterada");
    assert.equal(jsonEs.errors[0]?.file, "norma/rules/REG-DESC-001.md");
    assert.equal(typeof jsonEs.errors[0]?.message, "string");
    assert.deepEqual(jsonEs.warnings, []);
    const jsonEnRun = runNorma(["check", "--json", "--lang", "en-US"], { cwd: root });
    assert.equal(jsonEnRun.status, 1);
    const jsonEn = parseJson<CheckJson>(jsonEnRun.stdout);
    assert.equal(jsonEn.errors[0]?.code, "regla_alterada");
    assert.notEqual(jsonEn.errors[0]?.message, jsonEs.errors[0]?.message);
    assert.match(jsonEn.errors[0]?.message ?? "", /does not match its last approval/u);
    assert.equal(readText(rulePath), ruleBefore);
    assert.equal(readText(ledgerPath), ledgerBefore);
  } finally {
    fixture.cleanup();
  }
});
