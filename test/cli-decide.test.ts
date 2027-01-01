import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";

import { createCliWorkspace, parseJson, readText, runNorma, seedRuleWithCli, workspacePath } from "./cli-helpers.ts";

interface ReviewJson {
  readonly status: string;
  readonly decided_by?: string;
  readonly decided_at?: string;
  readonly decision_note?: string;
}

interface LedgerEntryJson {
  readonly seq: number;
  readonly action: string;
  readonly by: string;
  readonly note?: string;
}

function expectSuccess(result: ReturnType<typeof runNorma>): string {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function expectFunctionalError(result: ReturnType<typeof runNorma>, code: string): void {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, new RegExp(`^Error \\[${code}\\]: `, "u"));
}

function expectUsageError(result: ReturnType<typeof runNorma>): void {
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^Error \[uso\]: /u);
}

function readLedger(root: string): readonly LedgerEntryJson[] {
  const text = readText(workspacePath(root, "norma", "ledger.jsonl")).trim();
  if (text === "") {
    return [];
  }
  return text.split("\n").map((line) => parseJson<LedgerEntryJson>(line));
}

function reviewJson(root: string, proposalId: string): ReviewJson {
  return parseJson<ReviewJson>(expectSuccess(runNorma(["review", proposalId, "--json"], { cwd: root })));
}

function proposePendingRule(root: string, id: string): string {
  const output = expectSuccess(
    runNorma(
      ["propose", "--kind", "create", "--id", id, "--title", "Pendiente", "--owner", "Ventas", "--body", "Cuerpo."],
      { cwd: root },
    ),
  );
  const match = /P-\d+/u.exec(output);
  assert.notEqual(match, null);
  return match?.[0] ?? "";
}

test("approve requires --by, rejects invalid proposals and reports already decided proposals", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    seedRuleWithCli(root, { id: "REG-BASE-001", title: "Base", owner: "Ventas", body: "Contenido base." });
    const pendingId = proposePendingRule(root, "REG-PENDING-001");
    assert.equal(pendingId, "P-0002");
    const ledgerBefore = readText(workspacePath(root, "norma", "ledger.jsonl"));
    const proposalBefore = readText(workspacePath(root, "norma", "proposals", "P-0002.md"));

    expectUsageError(runNorma(["approve", pendingId], { cwd: root }));
    expectUsageError(runNorma(["approve", pendingId, "--by", "   "], { cwd: root }));
    expectUsageError(runNorma(["reject", pendingId], { cwd: root }));
    expectFunctionalError(runNorma(["approve", "P-9999", "--by", "Ana"], { cwd: root }), "propuesta_no_encontrada");
    expectFunctionalError(runNorma(["reject", "P-9999", "--by", "Ana"], { cwd: root }), "propuesta_no_encontrada");
    expectFunctionalError(runNorma(["approve", "P-0001", "--by", "Ana"], { cwd: root }), "propuesta_no_pendiente");
    assert.equal(readText(workspacePath(root, "norma", "ledger.jsonl")), ledgerBefore);
    assert.equal(readText(workspacePath(root, "norma", "proposals", "P-0002.md")), proposalBefore);

    const approved = expectSuccess(
      runNorma(["approve", pendingId, "--by", "Ana Pérez", "--note", "Con nota"], { cwd: root }),
    );
    assert.match(approved, /P-0002/u);
    assert.match(approved, /REG-PENDING-001/u);
    assert.match(approved, /v1/u);
    assert.match(approved, /seq 2/u);
    const decided = reviewJson(root, pendingId);
    assert.equal(decided.status, "approved");
    assert.equal(decided.decided_by, "Ana Pérez");
    assert.notEqual(decided.decided_at, undefined);
    assert.equal(decided.decision_note, "Con nota");
    const entries = readLedger(root);
    assert.equal(entries.length, 2);
    assert.equal(entries[1]?.note, "Con nota");
    const ledgerAfter = readText(workspacePath(root, "norma", "ledger.jsonl"));
    expectFunctionalError(
      runNorma(["approve", pendingId, "--by", "Ana Pérez"], { cwd: root }),
      "propuesta_no_pendiente",
    );
    assert.equal(readText(workspacePath(root, "norma", "ledger.jsonl")), ledgerAfter);
  } finally {
    fixture.cleanup();
  }
});

test("reject records the reason in the proposal and ledger without touching rules", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    const proposalId = proposePendingRule(root, "REG-REJ-001");
    assert.equal(proposalId, "P-0001");
    const rulesBefore = readdirSync(workspacePath(root, "norma", "rules"));
    const rejected = expectSuccess(
      runNorma(["reject", proposalId, "--by", "Ana Pérez", "--reason", "Falta aprobación"], { cwd: root }),
    );
    assert.match(rejected, /rechazada/u);
    assert.match(rejected, /seq 1/u);
    const review = parseJson<ReviewJson & { readonly kind: string }>(
      expectSuccess(runNorma(["review", proposalId, "--json"], { cwd: root })),
    );
    assert.equal(review.status, "rejected");
    assert.equal(review.decided_by, "Ana Pérez");
    assert.equal(review.decision_note, "Falta aprobación");
    const entries = readLedger(root);
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.action, "reject");
    assert.equal(entries[0]?.note, "Falta aprobación");
    assert.deepEqual(readdirSync(workspacePath(root, "norma", "rules")), rulesBefore);
    expectFunctionalError(runNorma(["reject", proposalId, "--by", "Ana"], { cwd: root }), "propuesta_no_pendiente");
    const check = parseJson<{ readonly stats: { readonly pending: number; readonly ledger_entries: number } }>(
      expectSuccess(runNorma(["check", "--json"], { cwd: root })),
    );
    assert.equal(check.stats.pending, 0);
    assert.equal(check.stats.ledger_entries, 1);
  } finally {
    fixture.cleanup();
  }
});

test("review filters by status, lists oldest first and reports unknown proposals", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    seedRuleWithCli(root, { id: "REG-A-001", title: "A", owner: "Ventas", body: "Cuerpo A." });
    proposePendingRule(root, "REG-B-001");
    const third = proposePendingRule(root, "REG-C-001");
    expectSuccess(runNorma(["reject", third, "--by", "Ana", "--reason", "No"], { cwd: root }));
    const idsFor = (status: string): readonly string[] =>
      parseJson<readonly { readonly id: string }[]>(
        expectSuccess(runNorma(["review", "--status", status, "--json"], { cwd: root })),
      ).map((item) => item.id);
    assert.deepEqual(idsFor("pending"), ["P-0002"]);
    assert.deepEqual(idsFor("approved"), ["P-0001"]);
    assert.deepEqual(idsFor("rejected"), ["P-0003"]);
    assert.deepEqual(idsFor("all"), ["P-0001", "P-0002", "P-0003"]);
    const pendingHuman = expectSuccess(runNorma(["review"], { cwd: root }));
    assert.match(pendingHuman, /P-0002/u);
    assert.equal(pendingHuman.includes("P-0001"), false);
    const decidedHuman = expectSuccess(runNorma(["review", "P-0003"], { cwd: root }));
    assert.match(decidedHuman, /rejected/u);
    assert.match(decidedHuman, /Ana/u);
    assert.match(decidedHuman, /No/u);
    expectFunctionalError(runNorma(["review", "P-9999"], { cwd: root }), "propuesta_no_encontrada");
    expectFunctionalError(runNorma(["review", "P-9999", "--json"], { cwd: root }), "propuesta_no_encontrada");
  } finally {
    fixture.cleanup();
  }
});

test("review reports an empty list in both locales", () => {
  const spanish = createCliWorkspace("es");
  const english = createCliWorkspace("en-US");
  try {
    const es = expectSuccess(runNorma(["review"], { cwd: spanish.root }));
    assert.match(es, /No hay propuestas que mostrar\./u);
    const en = expectSuccess(runNorma(["review"], { cwd: english.root }));
    assert.match(en, /No proposals to show\./u);
    const json = parseJson<readonly unknown[]>(expectSuccess(runNorma(["review", "--json"], { cwd: spanish.root })));
    assert.deepEqual(json, []);
  } finally {
    spanish.cleanup();
    english.cleanup();
  }
});
