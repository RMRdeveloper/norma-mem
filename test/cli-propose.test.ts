import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";

import { createCliWorkspace, parseJson, runNorma, seedRuleWithCli, workspacePath, writeText } from "./cli-helpers.ts";
import { cleanEnv } from "./helpers.ts";

interface ReviewJson {
  readonly id: string;
  readonly author: string;
  readonly tags?: readonly string[];
  readonly scope?: readonly string[];
  readonly relations?: readonly { readonly type: string; readonly target: string }[];
  readonly body: string;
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

function proposalFileNames(root: string): readonly string[] {
  return readdirSync(workspacePath(root, "norma", "proposals")).toSorted();
}

function reviewJson(root: string, proposalId: string): ReviewJson {
  return parseJson<ReviewJson>(expectSuccess(runNorma(["review", proposalId, "--json"], { cwd: root })));
}

test("propose reads the body from stdin and '-' and resolves the author from the environment", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    const implicitStdin = runNorma(
      ["propose", "--id", "REG-STDIN-001", "--title", "Desde stdin", "--owner", "Ventas"],
      { cwd: root, input: "Cuerpo desde stdin\n", env: cleanEnv({ NORMA_AUTHOR: "Autora CLI" }) },
    );
    assert.match(expectSuccess(implicitStdin), /P-0001/u);
    const fromStdin = reviewJson(root, "P-0001");
    assert.equal(fromStdin.body, "Cuerpo desde stdin");
    assert.equal(fromStdin.author, "Autora CLI");

    const dash = runNorma(
      ["propose", "--id", "REG-DASH-001", "--title", "Por guion", "--owner", "Ventas", "--body-file", "-"],
      { cwd: root, input: "Cuerpo por guion\n" },
    );
    assert.match(expectSuccess(dash), /P-0002/u);
    assert.equal(reviewJson(root, "P-0002").body, "Cuerpo por guion");

    const fromEnv = runNorma(
      ["propose", "--id", "REG-ENV-001", "--title", "Autor del entorno", "--owner", "Ventas", "--body", "Texto"],
      { cwd: root, env: cleanEnv({ NORMA_AUTHOR: "", USER: "persona-test", USERNAME: "" }) },
    );
    assert.match(expectSuccess(fromEnv), /P-0003/u);
    assert.equal(reviewJson(root, "P-0003").author, "persona-test");
  } finally {
    fixture.cleanup();
  }
});

test("propose reads --body-file, normalizes labels and accepts --rule-id and --author", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    writeText(workspacePath(root, "body.md"), "Cuerpo desde archivo\n");
    const fromFile = expectSuccess(
      runNorma(
        [
          "propose",
          "--rule-id",
          "REG-FILE-001",
          "--title",
          "Desde archivo",
          "--owner",
          "Ventas",
          "--body-file",
          "body.md",
          "--tags",
          "A, b ,a",
          "--scope",
          "Ventas, ventas, Ops",
          "--author",
          "Bea",
        ],
        { cwd: root },
      ),
    );
    assert.match(fromFile, /P-0001/u);
    const fileProposal = reviewJson(root, "P-0001");
    assert.equal(fileProposal.body, "Cuerpo desde archivo");
    assert.equal(fileProposal.author, "Bea");
    assert.deepEqual(fileProposal.tags, ["A", "b"]);
    assert.deepEqual(fileProposal.scope, ["Ventas", "Ops"]);
  } finally {
    fixture.cleanup();
  }
});

test("propose rejects missing body files, invalid usage and missing create fields without writing", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    const missingFile = runNorma(
      ["propose", "--id", "REG-NO-001", "--title", "X", "--owner", "Ventas", "--body-file", "missing.md"],
      { cwd: root },
    );
    expectFunctionalError(missingFile, "validacion");
    assert.match(missingFile.stderr, /No se pudo leer el archivo de cuerpo/u);

    const conflict = runNorma(
      ["propose", "--id", "REG-NO-001", "--title", "X", "--owner", "Ventas", "--body", "A", "--body-file", "x.md"],
      { cwd: root },
    );
    expectUsageError(conflict);
    assert.match(conflict.stderr, /no se puede combinar/u);

    expectUsageError(runNorma(["propose", "--title", "X", "--owner", "Ventas", "--body", "A"], { cwd: root }));
    expectUsageError(
      runNorma(["propose", "--kind", "bogus", "--id", "REG-NO-001", "--owner", "Ventas", "--body", "A"], {
        cwd: root,
      }),
    );
    expectFunctionalError(
      runNorma(["propose", "--id", "REG-NO-001", "--owner", "Ventas", "--body", "A"], { cwd: root }),
      "validacion",
    );
    expectFunctionalError(
      runNorma(["propose", "--id", "REG-NO-001", "--title", "X", "--body", "A"], { cwd: root }),
      "validacion",
    );
    assert.deepEqual(proposalFileNames(root), []);
  } finally {
    fixture.cleanup();
  }
});

function assertInvalidRelations(root: string): void {
  const baseArgs = ["propose", "--title", "Relacionada", "--owner", "Ventas", "--body", "Texto de prueba."];
  expectFunctionalError(
    runNorma([...baseArgs, "--id", "REG-REL-001", "--relation", "blocks:REG-BASE-001"], { cwd: root }),
    "relacion_invalida",
  );
  expectFunctionalError(
    runNorma([...baseArgs, "--id", "REG-REL-001", "--relation", "depends_on:REG-MISSING-001"], { cwd: root }),
    "relacion_rota",
  );
  expectFunctionalError(
    runNorma([...baseArgs, "--id", "REG-REL-001", "--relation", "depends_on:REG-REL-001"], { cwd: root }),
    "relacion_autoreferencia",
  );
  expectFunctionalError(
    runNorma(
      [
        ...baseArgs,
        "--id",
        "REG-REL-001",
        "--relation",
        "depends_on:REG-BASE-001",
        "--relation",
        "depends_on:REG-BASE-001",
      ],
      { cwd: root },
    ),
    "relacion_duplicada",
  );
}

test("propose validates typed relations and rejects conflicting relation flags", () => {
  const fixture = createCliWorkspace("es");
  const root = fixture.root;
  try {
    seedRuleWithCli(root, {
      id: "REG-BASE-001",
      title: "Regla base",
      owner: "Ventas",
      body: "La regla base define el límite general.",
    });
    assertInvalidRelations(root);
    assert.deepEqual(proposalFileNames(root), ["P-0001.md"]);
    const baseArgs = ["propose", "--title", "Relacionada", "--owner", "Ventas", "--body", "Texto de prueba."];

    const valid = expectSuccess(
      runNorma([...baseArgs, "--id", "REG-REL-001", "--relation", "depends_on:REG-BASE-001"], { cwd: root }),
    );
    assert.match(valid, /P-0002/u);
    assert.deepEqual(reviewJson(root, "P-0002").relations, [{ type: "depends_on", target: "REG-BASE-001" }]);

    const conflict = runNorma(
      [...baseArgs, "--id", "REG-REL-002", "--clear-relations", "--relation", "depends_on:REG-BASE-001"],
      { cwd: root },
    );
    expectUsageError(conflict);
    assert.deepEqual(proposalFileNames(root), ["P-0001.md", "P-0002.md"]);
  } finally {
    fixture.cleanup();
  }
});
