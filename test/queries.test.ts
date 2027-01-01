import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { approveProposal, listAllProposals, listProposals } from "#core/proposals.ts";
import { getRule, listRules, searchWorkspace } from "#core/queries.ts";
import { ERROR_CODES } from "#core/types.ts";

import { propose, proposeAndApprove, sequentialDeps } from "./f4-helpers.ts";
import { makeWorkspace, requireErr, requireOk } from "./helpers.ts";

function seedRulesForListing(paths: Parameters<typeof listRules>[0]): void {
  proposeAndApprove(paths, {
    kind: "create",
    ruleId: "REG-B-001",
    title: "Regla B",
    owner: "Ventas",
    body: "Contenido B.",
  });
  proposeAndApprove(paths, {
    kind: "create",
    ruleId: "REG-A-001",
    title: "Regla A",
    owner: "Ventas",
    body: "Contenido A.",
  });
  proposeAndApprove(paths, {
    kind: "create",
    ruleId: "REG-C-001",
    title: "Regla C",
    owner: "Ventas",
    body: "Contenido C.",
  });
  proposeAndApprove(paths, { kind: "deprecate", ruleId: "REG-C-001", body: "Ya no aplica." });
}

test("listRules filters by status, sorts by id and applies limit while keeping total", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  seedRulesForListing(paths);
  const active = requireOk(listRules(paths));
  assert.equal(active.total, 2);
  assert.deepEqual(
    active.rules.map((rule) => rule.id),
    ["REG-A-001", "REG-B-001"],
  );
  const deprecated = requireOk(listRules(paths, { status: "deprecated" }));
  assert.equal(deprecated.total, 1);
  assert.deepEqual(
    deprecated.rules.map((rule) => rule.id),
    ["REG-C-001"],
  );
  const limited = requireOk(listRules(paths, { status: "all", limit: 2 }));
  assert.equal(limited.total, 3);
  assert.deepEqual(
    limited.rules.map((rule) => rule.id),
    ["REG-A-001", "REG-B-001"],
  );
  assert.equal(requireOk(listRules(paths, { status: "all" })).rules.length, 3);
  assert.deepEqual(requireOk(listRules(paths, { status: "all", limit: 0 })), {
    total: 3,
    rules: [],
  });
});

test("getRule returns the parsed rule with raw source and reports rule_not_found", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  proposeAndApprove(paths, {
    kind: "create",
    ruleId: "REG-GET-001",
    title: "Regla consultable",
    owner: "Ventas",
    body: "Contenido consultable.",
  });
  const found = requireOk(getRule(paths, "REG-GET-001"));
  const raw = readFileSync(join(paths.rulesDir, "REG-GET-001.md"), "utf8");
  assert.equal(found.raw, raw);
  assert.equal(found.rule.id, "REG-GET-001");
  assert.equal(found.rule.body, "Contenido consultable.");

  const missing = requireErr(getRule(paths, "REG-NOPE-001"));
  assert.equal(missing.code, ERROR_CODES.ruleNotFound);
  assert.equal(missing.params["id"], "REG-NOPE-001");

  const invalidMissing = requireErr(getRule(paths, "not-an-id"));
  assert.equal(invalidMissing.code, ERROR_CODES.ruleNotFound);
  assert.equal(invalidMissing.params["id"], "not-an-id");
});

test("searchWorkspace searches the current snapshot and honors limits and deprecated rules", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  proposeAndApprove(paths, {
    kind: "create",
    ruleId: "REG-SEA-001",
    title: "Descuentos activos",
    owner: "Ventas",
    body: "Los descuentos manuales tienen un máximo.",
  });
  proposeAndApprove(paths, {
    kind: "create",
    ruleId: "REG-SEA-002",
    title: "Descuentos antiguos",
    owner: "Ventas",
    body: "Antiguos descuentos por volumen.",
  });
  proposeAndApprove(paths, { kind: "deprecate", ruleId: "REG-SEA-002", body: "Regla retirada." });

  const activeHits = requireOk(searchWorkspace(paths, "descuentos"));
  assert.deepEqual(
    activeHits.map((hit) => hit.rule.id),
    ["REG-SEA-001"],
  );
  const allHits = requireOk(searchWorkspace(paths, "descuentos", { includeDeprecated: true, limit: 10 }));
  assert.deepEqual(allHits.map((hit) => hit.rule.id).toSorted(), ["REG-SEA-001", "REG-SEA-002"]);
  assert.equal(requireOk(searchWorkspace(paths, "descuentos", { includeDeprecated: true, limit: 1 })).length, 1);
  assert.deepEqual(requireOk(searchWorkspace(paths, "inexistente")), []);
});

test("listAllProposals returns every matching proposal across pages in creation order", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  const createdIds: string[] = [];
  for (let index = 1; index <= 53; index += 1) {
    const suffix = String(index).padStart(3, "0");
    const proposal = propose(paths, {
      kind: "create",
      ruleId: `REG-PAGE-${suffix}`,
      title: `Regla ${suffix}`,
      owner: "Ventas",
      body: `Contenido ${suffix}.`,
    });
    createdIds.push(proposal.id);
  }
  assert.equal(requireOk(listProposals(paths)).proposals.length, 20);
  const pending = requireOk(listAllProposals(paths));
  assert.equal(pending.length, 53);
  assert.deepEqual(
    pending.map((summary) => summary.id),
    createdIds,
  );
  requireOk(approveProposal(paths, { proposalId: createdIds[0] ?? "", by: "Ana Pérez" }, sequentialDeps));
  const remaining = requireOk(listAllProposals(paths, { status: "pending" }));
  assert.equal(remaining.length, 52);
  const approved = requireOk(listAllProposals(paths, { status: "approved" }));
  assert.deepEqual(
    approved.map((summary) => summary.id),
    [createdIds[0]],
  );
  assert.equal(requireOk(listAllProposals(paths, { status: "all" })).length, 53);
  assert.deepEqual(requireOk(listAllProposals(paths, { status: "rejected" })), []);
});
