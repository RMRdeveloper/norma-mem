import assert from "node:assert/strict";
import test from "node:test";

import { createCliWorkspace, parseJson, readText, runNorma, seedRuleWithCli, workspacePath } from "./cli-helpers.ts";

interface ReviewJson {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
  readonly title: string;
  readonly author: string;
  readonly owner?: string;
  readonly tags?: readonly string[];
  readonly scope?: readonly string[];
  readonly relations?: readonly { readonly type: string; readonly target: string }[];
  readonly source?: string;
  readonly rationale?: string;
  readonly body: string;
}

interface RuleJson {
  readonly title: string;
  readonly status: string;
  readonly version: number;
  readonly owner: string;
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly relations: readonly { readonly type: string; readonly target: string }[];
  readonly source: string | null;
  readonly approved_by: string;
  readonly body: string;
}

const CREATE_RULE_ARGS = [
  "propose",
  "--kind",
  "create",
  "--id",
  "REG-DEP-001",
  "--title",
  "Título vigente",
  "--owner",
  "Finanzas",
  "--tags",
  "facturacion,core",
  "--scope",
  "billing",
  "--relation",
  "depends_on:REG-BASE-001",
  "--source",
  "Fuente vigente",
  "--body",
  "Cuerpo vigente.",
] as const;

const DEPRECATE_ARGS = [
  "propose",
  "--kind",
  "deprecate",
  "--id",
  "REG-DEP-001",
  "--title",
  "Título intruso",
  "--owner",
  "Owner intruso",
  "--tags",
  "tag-intrusa",
  "--scope",
  "scope-intruso",
  "--relation",
  "depends_on:REG-BASE-001",
  "--source",
  "Fuente intrusa",
  "--rationale",
  "Rationale permitido.",
  "--body",
  "Motivo real de deprecación.",
] as const;

interface SeededRule {
  readonly root: string;
  readonly rulePath: string;
  readonly ruleBefore: string;
  readonly cleanup: () => void;
}

function expectSuccess(result: ReturnType<typeof runNorma>): string {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function reviewJson(root: string, proposalId: string): ReviewJson {
  return parseJson<ReviewJson>(expectSuccess(runNorma(["review", proposalId, "--json"], { cwd: root })));
}

function seedDeprecatableRule(): SeededRule {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  seedRuleWithCli(root, {
    id: "REG-BASE-001",
    title: "Regla base",
    owner: "Finanzas",
    body: "Contenido base.",
  });
  const created = expectSuccess(runNorma([...CREATE_RULE_ARGS], { cwd: root }));
  const proposalId = /P-\d+/u.exec(created)?.[0];
  assert.ok(proposalId);
  expectSuccess(runNorma(["approve", proposalId, "--by", "Ana Pérez"], { cwd: root }));
  const rulePath = workspacePath(root, "norma", "rules", "REG-DEP-001.md");
  return { root, rulePath, ruleBefore: readText(rulePath), cleanup: fixture.cleanup };
}

function proposeDeprecation(root: string): string {
  const stdout = expectSuccess(runNorma([...DEPRECATE_ARGS], { cwd: root }));
  const proposalId = /P-\d+/u.exec(stdout)?.[0];
  assert.ok(proposalId);
  return proposalId;
}

test("propose --kind deprecate ignores metadata flags in the created proposal", (t) => {
  const seeded = seedDeprecatableRule();
  t.after(seeded.cleanup);
  const proposalId = proposeDeprecation(seeded.root);
  const review = reviewJson(seeded.root, proposalId);
  assert.equal(review.kind, "deprecate");
  assert.equal(review.title, "Título vigente");
  assert.equal(review.rationale, "Rationale permitido.");
  assert.equal(review.body, "Motivo real de deprecación.");
  for (const field of ["owner", "tags", "scope", "relations", "source"]) {
    assert.equal(Object.hasOwn(review, field), false, field);
  }
  const human = expectSuccess(runNorma(["review", proposalId], { cwd: seeded.root }));
  assert.match(human, /Título: Título vigente/u);
  assert.match(human, /Motivo: Rationale permitido\./u);
  assert.equal(human.includes("intrus"), false);
  assert.equal(readText(seeded.rulePath), seeded.ruleBefore);
});

test("approving a deprecate proposal changes only status, version and approval metadata", (t) => {
  const seeded = seedDeprecatableRule();
  t.after(seeded.cleanup);
  const proposalId = proposeDeprecation(seeded.root);
  const approved = expectSuccess(runNorma(["approve", proposalId, "--by", "Ana Pérez"], { cwd: seeded.root }));
  assert.match(approved, /v2/u);
  const after = parseJson<RuleJson>(expectSuccess(runNorma(["show", "REG-DEP-001", "--json"], { cwd: seeded.root })));
  assert.equal(after.status, "deprecated");
  assert.equal(after.version, 2);
  assert.equal(after.title, "Título vigente");
  assert.equal(after.owner, "Finanzas");
  assert.deepEqual(after.tags, ["facturacion", "core"]);
  assert.deepEqual(after.scope, ["billing"]);
  assert.deepEqual(after.relations, [{ type: "depends_on", target: "REG-BASE-001" }]);
  assert.equal(after.source, "Fuente vigente");
  assert.equal(after.approved_by, "Ana Pérez");
  assert.equal(after.body, "Cuerpo vigente.");
});
