import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { createCliWorkspace, fileExists, parseJson, readText, runNorma, workspacePath } from "./cli-helpers.ts";

type Locale = "es" | "en-US";
type Run = (args: readonly string[]) => ReturnType<typeof runNorma>;

const EXPECTED = {
  es: {
    created: "Propuesta P-0001 creada (pendiente de aprobación humana). Revisa: norma review P-0001",
    approved: "aprobada",
    rejected: "rechazada",
    alreadyInitialized: /ya inicializado/u,
    approveHint: /norma approve P-0001/u,
    rejectHint: /norma reject P-0001/u,
    statsFragment: "reglas 2 (activas 2, deprecadas 0)",
    clean: "Sin errores ni avisos.",
  },
  "en-US": {
    created: "Proposal P-0001 created (pending human approval). Review it with: norma review P-0001",
    approved: "approved",
    rejected: "rejected",
    alreadyInitialized: /already initialized/u,
    approveHint: /norma approve P-0001/u,
    rejectHint: /norma reject P-0001/u,
    statsFragment: "rules 2 (active 2, deprecated 0)",
    clean: "No errors or warnings.",
  },
} as const;

interface ReviewJson {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
  readonly decided_by?: string;
  readonly decision_note?: string;
  readonly diff?: string;
}

interface CheckJson {
  readonly ok: boolean;
  readonly errors: readonly { readonly code: string }[];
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

function readRules(root: string): Readonly<Record<string, string>> {
  const dir = workspacePath(root, "norma", "rules");
  return Object.fromEntries(readdirSync(dir).map((name) => [name, readText(join(dir, name))]));
}

function assertInitialized(root: string, locale: Locale, run: Run, expected: (typeof EXPECTED)[Locale]): void {
  assert.match(expectSuccess(run(["init"])), expected.alreadyInitialized);
  const config = readText(workspacePath(root, "norma", "config.json"));
  assert.match(config, new RegExp(`"locale": "${locale}"`, "u"));
}

function assertCreateAndReview(root: string, run: Run, expected: (typeof EXPECTED)[Locale]): void {
  const proposed = expectSuccess(
    run([
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-DESC-001",
      "--title",
      "Descuento máximo por pedido",
      "--owner",
      "Ventas",
      "--tags",
      "descuentos,ventas",
      "--scope",
      "ventas",
      "--source",
      "Política v1",
      "--rationale",
      "Límite comercial",
      "--author",
      "Ana Pérez",
      "--body",
      "El descuento manual máximo por pedido es del 15 % sobre el subtotal.",
    ]),
  );
  assert.equal(proposed.trim(), expected.created);
  assert.equal(fileExists(workspacePath(root, "norma", "rules", "REG-DESC-001.md")), false);
  assert.equal(readText(workspacePath(root, "norma", "ledger.jsonl")), "");
  const listed = expectSuccess(run(["review"]));
  assert.match(listed, /P-0001\s+create\s+pending\s+REG-DESC-001/u);
  const listedJson = parseJson<readonly { readonly id: string; readonly rule_id: string }[]>(
    expectSuccess(run(["review", "--json"])),
  );
  assert.equal(listedJson.length, 1);
  assert.equal(listedJson[0]?.rule_id, "REG-DESC-001");
  const reviewed = expectSuccess(run(["review", "P-0001"]));
  assert.match(reviewed, /Descuento máximo por pedido/u);
  assert.match(reviewed, /El descuento manual máximo por pedido es del 15 % sobre el subtotal\./u);
  assert.match(reviewed, expected.approveHint);
  assert.match(reviewed, expected.rejectHint);
  const reviewJson = parseJson<ReviewJson>(expectSuccess(run(["review", "P-0001", "--json"])));
  assert.equal(reviewJson.kind, "create");
  assert.equal(reviewJson.status, "pending");
  assert.equal(Object.hasOwn(reviewJson, "diff"), false);
}

function assertApprovals(run: Run, expected: (typeof EXPECTED)[Locale]): void {
  const approvedFirst = expectSuccess(run(["approve", "P-0001", "--by", "Ana Pérez", "--note", "Revisada"]));
  assert.match(approvedFirst, new RegExp(expected.approved, "u"));
  assert.match(approvedFirst, /REG-DESC-001/u);
  assert.match(approvedFirst, /v1/u);
  assert.match(approvedFirst, /norma\/rules\/REG-DESC-001\.md/u);
  assert.match(approvedFirst, /seq 1/u);
  expectSuccess(
    run([
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-FAC-001",
      "--title",
      "Facturación mensual",
      "--owner",
      "Finanzas",
      "--body",
      "Las facturas se emiten el último día hábil.",
    ]),
  );
  const approvedSecond = expectSuccess(run(["approve", "P-0002", "--by", "Ana Pérez"]));
  assert.match(approvedSecond, /REG-FAC-001/u);
  assert.match(approvedSecond, /seq 2/u);
}

function assertRejection(root: string, run: Run, expected: (typeof EXPECTED)[Locale]): void {
  expectSuccess(
    run([
      "propose",
      "--kind",
      "create",
      "--id",
      "REG-REJ-001",
      "--title",
      "Rechazada",
      "--owner",
      "Ventas",
      "--body",
      "No debe aprobarse.",
    ]),
  );
  const rejected = expectSuccess(run(["reject", "P-0003", "--by", "Ana Pérez", "--reason", "Duplicada"]));
  assert.match(rejected, new RegExp(expected.rejected, "u"));
  assert.match(rejected, /seq 3/u);
  assert.equal(fileExists(workspacePath(root, "norma", "rules", "REG-REJ-001.md")), false);
  const reviewRejected = parseJson<ReviewJson>(expectSuccess(run(["review", "P-0003", "--json"])));
  assert.equal(reviewRejected.status, "rejected");
  assert.equal(reviewRejected.decided_by, "Ana Pérez");
  assert.equal(reviewRejected.decision_note, "Duplicada");
  assert.equal(
    readText(workspacePath(root, "norma", "ledger.jsonl"))
      .trim()
      .split("\n").length,
    3,
  );
}

function assertFinalCheck(run: Run, expected: (typeof EXPECTED)[Locale]): void {
  const checkHuman = expectSuccess(run(["check"]));
  assert.equal(checkHuman.includes(expected.clean), true);
  assert.equal(checkHuman.includes(expected.statsFragment), true);
  const check = parseJson<CheckJson>(expectSuccess(run(["check", "--json"])));
  assert.equal(check.ok, true);
  assert.deepEqual(check.errors, []);
  assert.deepEqual(check.warnings, []);
  assert.deepEqual(check.stats, {
    rules: 2,
    active: 2,
    deprecated: 0,
    proposals: 3,
    pending: 0,
    ledger_entries: 3,
  });
}

function runCreateRejectWorkflow(locale: Locale): Readonly<Record<string, string>> {
  const expected = EXPECTED[locale];
  const fixture = createCliWorkspace(locale);
  const run: Run = (args) => runNorma(args, { cwd: fixture.root });
  try {
    assertInitialized(fixture.root, locale, run, expected);
    assertCreateAndReview(fixture.root, run, expected);
    assertApprovals(run, expected);
    assertRejection(fixture.root, run, expected);
    assertFinalCheck(run, expected);
    return readRules(fixture.root);
  } finally {
    fixture.cleanup();
  }
}

test("CLI completes create, review, approve, reject and check in es and en-US with identical rules", () => {
  const spanishRules = runCreateRejectWorkflow("es");
  const englishRules = runCreateRejectWorkflow("en-US");
  assert.deepEqual(Object.keys(spanishRules), ["REG-DESC-001.md", "REG-FAC-001.md"]);
  assert.deepEqual(englishRules, spanishRules);
});

test("a fresh workspace check reports clean output without errors or warnings", () => {
  const fixture = createCliWorkspace("es");
  try {
    const human = expectSuccess(runNorma(["check"], { cwd: fixture.root }));
    assert.match(human, /Sin errores ni avisos\./u);
    assert.match(human, /Estadísticas: reglas 0 \(activas 0, deprecadas 0\)/u);
    const json = parseJson<CheckJson>(expectSuccess(runNorma(["check", "--json"], { cwd: fixture.root })));
    assert.deepEqual(json, {
      ok: true,
      errors: [],
      warnings: [],
      stats: { rules: 0, active: 0, deprecated: 0, proposals: 0, pending: 0, ledger_entries: 0 },
    });
  } finally {
    fixture.cleanup();
  }
});
