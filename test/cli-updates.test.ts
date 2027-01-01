import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";

import { createCliWorkspace, parseJson, readText, runNorma, seedRuleWithCli, workspacePath } from "./cli-helpers.ts";

type Locale = "es" | "en-US";
type Run = (args: readonly string[]) => ReturnType<typeof runNorma>;
type Expected = (typeof EXPECTED)[Locale];

const EXPECTED = {
  es: {
    currentLabel: "--- actual",
    proposedLabel: "+++ propuesto",
    deprecationState: "Estado actual de la regla: v1 · activa",
    searchNotFound: "No hay reglas en la memoria para esta consulta",
    contextNotFound: "No hay reglas en la memoria para esta tarea",
    warningLevel: "AVISO [relacion_con_deprecada]",
    deprecatedLabel: "Estado: deprecada",
    clean: "Sin errores ni avisos.",
  },
  "en-US": {
    currentLabel: "--- current",
    proposedLabel: "+++ proposed",
    deprecationState: "Current rule state: v1 · active",
    searchNotFound: "There are no rules in memory for this query",
    contextNotFound: "There are no rules in memory for this task",
    warningLevel: "WARNING [relacion_con_deprecada]",
    deprecatedLabel: "Status: deprecated",
    clean: "No errors or warnings.",
  },
} as const;

interface RuleJson {
  readonly version: number;
  readonly status: string;
  readonly relations: readonly { readonly type: string; readonly target: string }[];
}

interface ReviewJson {
  readonly current_body?: string;
  readonly diff?: string;
  readonly relations?: readonly { readonly type: string; readonly target: string }[];
}

interface CheckJson {
  readonly ok: boolean;
  readonly warnings: readonly { readonly code: string }[];
  readonly stats: {
    readonly rules: number;
    readonly active: number;
    readonly deprecated: number;
    readonly proposals: number;
    readonly pending: number;
    readonly ledger_entries: number;
  };
}

function expectSuccess(result: ReturnType<typeof runNorma>): string {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function readRule(root: string, id: string): string {
  return readText(workspacePath(root, "norma", "rules", `${id}.md`));
}

function showRule(run: Run, id: string): RuleJson {
  return parseJson<RuleJson>(expectSuccess(run(["show", id, "--json"])));
}

function seedBaseRules(root: string): void {
  seedRuleWithCli(root, {
    id: "REG-FAC-001",
    title: "Facturación mensual",
    owner: "Finanzas",
    body: "Las facturas se emiten el último día hábil.",
  });
  seedRuleWithCli(root, {
    id: "REG-DESC-001",
    title: "Descuento máximo por pedido",
    owner: "Ventas",
    body: "El descuento manual máximo es del 15 %.",
  });
}

function promote(run: Run, body: string, extra: readonly string[]): void {
  expectSuccess(run(["propose", "--kind", "update", "--id", "REG-DESC-001", "--body", body, ...extra]));
}

function assertUpdateDiff(root: string, run: Run, expected: Expected): void {
  expectSuccess(
    run([
      "propose",
      "--kind",
      "update",
      "--id",
      "REG-DESC-001",
      "--body",
      "El descuento manual máximo es del 20 %.",
      "--relation",
      "depends_on:REG-FAC-001",
      "--rationale",
      "Subir el límite",
    ]),
  );
  const reviewHuman = expectSuccess(run(["review", "P-0003"]));
  assert.equal(reviewHuman.includes(expected.currentLabel), true);
  assert.equal(reviewHuman.includes(expected.proposedLabel), true);
  assert.match(reviewHuman, /-El descuento manual máximo es del 15 %\./u);
  assert.match(reviewHuman, /\+El descuento manual máximo es del 20 %\./u);
  const review = parseJson<ReviewJson>(expectSuccess(run(["review", "P-0003", "--json"])));
  assert.equal(review.current_body, "El descuento manual máximo es del 15 %.");
  assert.equal((review.diff ?? "").includes(expected.currentLabel), true);
  assert.equal((review.diff ?? "").includes(expected.proposedLabel), true);
  assert.deepEqual(review.relations, [{ type: "depends_on", target: "REG-FAC-001" }]);
  assert.match(expectSuccess(run(["approve", "P-0003", "--by", "Ana Pérez"])), /v2/u);
  const updated = showRule(run, "REG-DESC-001");
  assert.equal(updated.version, 2);
  assert.deepEqual(updated.relations, [{ type: "depends_on", target: "REG-FAC-001" }]);
  assert.equal(readRule(root, "REG-DESC-001").includes("20 %"), true);
}

function assertRelationModes(run: Run): void {
  promote(run, "El descuento manual máximo es del 25 %.", []);
  expectSuccess(run(["approve", "P-0004", "--by", "Ana Pérez"]));
  assert.deepEqual(showRule(run, "REG-DESC-001").relations, [{ type: "depends_on", target: "REG-FAC-001" }]);
  promote(run, "El descuento manual máximo es del 30 %.", ["--relation", "refines:REG-FAC-001"]);
  expectSuccess(run(["approve", "P-0005", "--by", "Ana Pérez"]));
  assert.deepEqual(showRule(run, "REG-DESC-001").relations, [{ type: "refines", target: "REG-FAC-001" }]);
}

function assertDeprecationAndSearch(run: Run, expected: Expected): void {
  expectSuccess(
    run([
      "propose",
      "--kind",
      "deprecate",
      "--id",
      "REG-FAC-001",
      "--body",
      "Regla sustituida",
      "--rationale",
      "Fin del proceso",
    ]),
  );
  const reviewHuman = expectSuccess(run(["review", "P-0006"]));
  assert.equal(reviewHuman.includes(expected.deprecationState), true);
  assert.match(reviewHuman, /Regla sustituida/u);
  expectSuccess(run(["approve", "P-0006", "--by", "Ana Pérez"]));
  assert.equal(showRule(run, "REG-FAC-001").status, "deprecated");
  assert.equal(expectSuccess(run(["show", "REG-FAC-001"])).includes(expected.deprecatedLabel), true);
  const search = parseJson<{ readonly not_found: boolean; readonly results: readonly { readonly id: string }[] }>(
    expectSuccess(run(["search", "facturación", "--include-deprecated", "--json"])),
  );
  assert.equal(search.not_found, false);
  assert.deepEqual(
    search.results.map((hit) => hit.id),
    ["REG-FAC-001"],
  );
  const searchDefault = parseJson<{ readonly not_found: boolean }>(
    expectSuccess(run(["search", "facturación", "--json"])),
  );
  assert.equal(searchDefault.not_found, true);
  assert.equal(expectSuccess(run(["search", "facturación"])).includes(expected.searchNotFound), true);
  const context = parseJson<{ readonly not_found: boolean; readonly markdown: string }>(
    expectSuccess(run(["context", "facturación mensual", "--json"])),
  );
  assert.equal(context.not_found, true);
  assert.equal(context.markdown.includes(expected.contextNotFound), true);
}

function assertWarningCheck(run: Run, expected: Expected): void {
  assert.equal(expectSuccess(run(["check"])).includes(expected.warningLevel), true);
  const report = parseJson<CheckJson>(expectSuccess(run(["check", "--json"])));
  assert.equal(report.ok, true);
  assert.deepEqual(
    report.warnings.map((warning) => warning.code),
    ["relacion_con_deprecada"],
  );
  assert.deepEqual(report.stats, {
    rules: 2,
    active: 1,
    deprecated: 1,
    proposals: 6,
    pending: 0,
    ledger_entries: 6,
  });
}

function assertClearRelations(run: Run, expected: Expected): void {
  promote(run, "El descuento manual máximo es del 35 %.", ["--clear-relations"]);
  expectSuccess(run(["approve", "P-0007", "--by", "Ana Pérez"]));
  assert.deepEqual(showRule(run, "REG-DESC-001").relations, []);
  const report = parseJson<CheckJson>(expectSuccess(run(["check", "--json"])));
  assert.equal(report.ok, true);
  assert.deepEqual(report.warnings, []);
  assert.equal(expectSuccess(run(["check"])).includes(expected.clean), true);
}

function runUpdateFlow(locale: Locale): Readonly<Record<string, string>> {
  const expected = EXPECTED[locale];
  const fixture = createCliWorkspace(locale);
  const root = fixture.root;
  const run: Run = (args) => runNorma(args, { cwd: root });
  try {
    seedBaseRules(root);
    assertUpdateDiff(root, run, expected);
    assertRelationModes(run);
    assertDeprecationAndSearch(run, expected);
    assertWarningCheck(run, expected);
    assertClearRelations(run, expected);
    return Object.fromEntries(
      readdirSync(workspacePath(root, "norma", "rules")).map((name) => [
        name,
        readRule(root, name.replace(/\.md$/u, "")),
      ]),
    );
  } finally {
    fixture.cleanup();
  }
}

test("CLI preserves, replaces and clears relations, deprecates rules and warns on deprecated targets", () => {
  const spanishRules = runUpdateFlow("es");
  const englishRules = runUpdateFlow("en-US");
  assert.deepEqual(Object.keys(spanishRules), ["REG-DESC-001.md", "REG-FAC-001.md"]);
  assert.deepEqual(englishRules, spanishRules);
});
