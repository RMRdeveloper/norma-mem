import assert from "node:assert/strict";
import test from "node:test";

import { workspacePaths } from "#core/config.ts";

import { createCliWorkspace, parseJson, runNorma } from "./cli-helpers.ts";
import { propose, proposeAndReject } from "./f4-helpers.ts";

interface ReviewListJson {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
}

interface SeededLists {
  readonly pending: readonly string[];
  readonly rejected: readonly string[];
}

function seedProposalLists(root: string): SeededLists {
  const paths = workspacePaths(root);
  const pending: string[] = [];
  const rejected: string[] = [];
  for (let index = 1; index <= 51; index += 1) {
    const padded = String(index).padStart(3, "0");
    pending.push(
      propose(paths, {
        kind: "create",
        ruleId: `REG-LIST-${padded}-001`,
        title: `Pendiente ${index}`,
        owner: "Ventas",
        body: `Contenido pendiente ${index}.`,
      }).id,
    );
  }
  for (let index = 1; index <= 3; index += 1) {
    const padded = String(index).padStart(3, "0");
    rejected.push(
      proposeAndReject(
        paths,
        {
          kind: "create",
          ruleId: `REG-REJ-${padded}-001`,
          title: `Rechazada ${index}`,
          owner: "Ventas",
          body: `Contenido rechazado ${index}.`,
        },
        "Rechazada en prueba",
      ).proposal.id,
    );
  }
  return { pending, rejected };
}

function expectListedIds(output: string, expectedIds: readonly string[]): void {
  const lines = output.trimEnd().split("\n");
  assert.equal(lines.length, expectedIds.length);
  expectedIds.forEach((id, index) => {
    assert.equal(lines[index]?.startsWith(`${id}  `), true, `unexpected line ${index + 1}: ${lines[index] ?? ""}`);
  });
}

function expectSuccess(result: ReturnType<typeof runNorma>): string {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test("review without id lists all 51 pending proposals in human and JSON output", (t) => {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  const { pending } = seedProposalLists(fixture.root);
  assert.equal(pending.length, 51);

  const human = expectSuccess(runNorma(["review"], { cwd: fixture.root }));
  expectListedIds(human, pending);

  const json = parseJson<ReviewListJson[]>(expectSuccess(runNorma(["review", "--json"], { cwd: fixture.root })));
  assert.equal(json.length, 51);
  assert.deepEqual(
    json.map((summary) => summary.id),
    pending,
  );
  assert.equal(
    json.every((summary) => summary.kind === "create" && summary.status === "pending"),
    true,
  );
});

test("review --status paginates all matching proposals and excludes other statuses", (t) => {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  const { pending, rejected } = seedProposalLists(fixture.root);

  const pendingHuman = expectSuccess(runNorma(["review", "--status", "pending"], { cwd: fixture.root }));
  expectListedIds(pendingHuman, pending);
  const pendingJson = parseJson<ReviewListJson[]>(
    expectSuccess(runNorma(["review", "--status", "pending", "--json"], { cwd: fixture.root })),
  );
  assert.deepEqual(
    pendingJson.map((summary) => summary.id),
    pending,
  );

  const rejectedHuman = expectSuccess(runNorma(["review", "--status", "rejected"], { cwd: fixture.root }));
  expectListedIds(rejectedHuman, rejected);
  const rejectedJson = parseJson<ReviewListJson[]>(
    expectSuccess(runNorma(["review", "--status", "rejected", "--json"], { cwd: fixture.root })),
  );
  assert.deepEqual(
    rejectedJson.map((summary) => summary.id),
    rejected,
  );
  assert.equal(
    rejectedJson.every((summary) => summary.status === "rejected"),
    true,
  );
});
