import assert from "node:assert/strict";
import test from "node:test";

import { createProposal, resolveAuthor, type CreateProposalInput } from "#core/proposals.ts";
import { ERROR_CODES, VALIDATION_REASONS, type ErrorParams } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  proposeAndApprove,
  readProposalText,
  readWorkspaceData,
  sequentialDeps,
} from "./f4-helpers.ts";
import { FIXED_NOW_ISO, fixedDeps, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

interface InvalidCase {
  readonly name: string;
  readonly input: CreateProposalInput;
  readonly params: ErrorParams;
}

const BASE_CREATE = {
  kind: "create",
  ruleId: "REG-ERR-001",
  title: "Regla de prueba",
  owner: "Ventas",
  body: "Contenido de la regla.",
  author: "tester",
} as const;

const INVALID_CREATE_CASES: readonly InvalidCase[] = [
  {
    name: "invalid kind",
    input: { ...BASE_CREATE, kind: "replace" },
    params: { field: "kind", reason: VALIDATION_REASONS.invalidField },
  },
  {
    name: "invalid rule id",
    input: { ...BASE_CREATE, ruleId: "bad" },
    params: { reason: VALIDATION_REASONS.invalidRuleId },
  },
  {
    name: "missing title",
    input: { ...BASE_CREATE, title: undefined },
    params: { field: "title", reason: VALIDATION_REASONS.empty },
  },
  {
    name: "empty owner",
    input: { ...BASE_CREATE, owner: " " },
    params: { field: "owner", reason: VALIDATION_REASONS.empty },
  },
  {
    name: "empty body",
    input: { ...BASE_CREATE, body: "  " },
    params: { field: "body", reason: VALIDATION_REASONS.empty },
  },
  {
    name: "title too long",
    input: { ...BASE_CREATE, title: "x".repeat(201) },
    params: { field: "title", reason: VALIDATION_REASONS.tooLong },
  },
  {
    name: "body too long",
    input: { ...BASE_CREATE, body: "x".repeat(65_537) },
    params: { field: "body", reason: VALIDATION_REASONS.tooLong },
  },
  {
    name: "rationale too long",
    input: { ...BASE_CREATE, rationale: "x".repeat(2001) },
    params: { field: "rationale", reason: VALIDATION_REASONS.tooLong },
  },
  {
    name: "author too long",
    input: { ...BASE_CREATE, author: "x".repeat(121) },
    params: { field: "author", reason: VALIDATION_REASONS.tooLong },
  },
  {
    name: "source too long",
    input: { ...BASE_CREATE, source: "x".repeat(501) },
    params: { field: "source", reason: VALIDATION_REASONS.tooLong },
  },
];

test("createProposal writes a canonical pending proposal without touching rules or ledger", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const before = readWorkspaceData(fixture.paths);
  const proposal = requireOk(
    createProposal(
      fixture.paths,
      {
        kind: "create",
        ruleId: "REG-DESC-001",
        title: "Descuento máximo por pedido",
        owner: "Ventas",
        tags: [" Descuentos ", "descuentos", ""],
        scope: ["Ventas", "ventas"],
        rationale: "El equipo comercial pidió documentar el límite.",
        body: "\n\nEl descuento manual máximo es del 15 %.\n\n",
        author: "agente-opencode",
      },
      sequentialDeps,
    ),
  );
  assert.equal(proposal.id, "P-0001");
  assert.equal(proposal.kind, "create");
  assert.equal(proposal.status, "pending");
  assert.equal(proposal.rule_id, "REG-DESC-001");
  assert.equal(proposal.owner, "Ventas");
  assert.equal(proposal.created_at, FIXED_NOW_ISO);
  assert.equal(proposal.author, "agente-opencode");
  assert.deepEqual(proposal.tags, ["Descuentos"]);
  assert.deepEqual(proposal.scope, ["Ventas"]);
  assert.equal(proposal.relations, undefined);
  assert.equal(proposal.body, "El descuento manual máximo es del 15 %.");
  const markdown = readProposalText(fixture.paths, "P-0001");
  assert.match(markdown, /^---\nid: P-0001\nkind: create\nstatus: pending\n/u);
  assert.match(markdown, /\nauthor: agente-opencode\n/u);
  const after = readWorkspaceData(fixture.paths);
  assert.deepEqual(after.rules, before.rules);
  assert.equal(after.ledger, before.ledger);
  assert.deepEqual(Object.keys(after.proposals), ["P-0001.md"]);
});

test("createProposal defaults tags, scope, relations and author for minimal creates", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const proposal = requireOk(
    createProposal(
      fixture.paths,
      { kind: "create", ruleId: "REG-MIN-001", title: "Mínima", owner: "Ventas", body: "Contenido." },
      sequentialDeps,
    ),
  );
  assert.equal(proposal.author, "desconocido");
  assert.deepEqual(proposal.tags, []);
  assert.deepEqual(proposal.scope, []);
  assert.equal(proposal.relations, undefined);
  assert.equal(proposal.source, undefined);
  assert.equal(proposal.rationale, undefined);
});

test("resolveAuthor prefers NORMA_AUTHOR, then USER, then USERNAME, then a default", () => {
  assert.equal(resolveAuthor({}), "desconocido");
  assert.equal(resolveAuthor({ USERNAME: "user-name" }), "user-name");
  assert.equal(resolveAuthor({ USER: "plain-user", USERNAME: "user-name" }), "plain-user");
  assert.equal(resolveAuthor({ NORMA_AUTHOR: "Norma Author", USER: "plain-user" }), "Norma Author");
  assert.equal(resolveAuthor({ NORMA_AUTHOR: " ", USER: "plain-user" }), "plain-user");
});

test("createProposal rejects invalid fields and limits without writing files", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  for (const invalidCase of INVALID_CREATE_CASES) {
    const error = requireErr(createProposal(fixture.paths, invalidCase.input, sequentialDeps));
    assert.equal(error.code, ERROR_CODES.validation, invalidCase.name);
    for (const [key, value] of Object.entries(invalidCase.params)) {
      assert.equal(error.params[key], value, invalidCase.name);
    }
  }
  const after = readWorkspaceData(fixture.paths);
  assert.deepEqual(after.proposals, {});
  assert.deepEqual(after.rules, {});
  assert.equal(after.ledger, "");
});

test("createProposal rejects existing rules, pending duplicates and proposal file collisions", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const existing = requireErr(createProposal(fixture.paths, { ...BASE_CREATE, ruleId: "REG-FAC-001" }, sequentialDeps));
  assert.equal(existing.code, ERROR_CODES.idConflict);
  assert.equal(existing.params["id"], "REG-FAC-001");
  assert.equal(existing.params["reason"], "rule_exists");

  propose(fixture.paths, { ...BASE_CREATE, ruleId: "REG-NEW-001" });
  const duplicate = requireErr(
    createProposal(fixture.paths, { ...BASE_CREATE, ruleId: "REG-NEW-001" }, sequentialDeps),
  );
  assert.equal(duplicate.code, ERROR_CODES.idConflict);
  assert.equal(duplicate.params["id"], "REG-NEW-001");
  assert.equal(duplicate.params["reason"], "pending_duplicate");

  const collision = requireErr(createProposal(fixture.paths, { ...BASE_CREATE, ruleId: "REG-OTHER-001" }, fixedDeps));
  assert.equal(collision.code, ERROR_CODES.idConflict);
  assert.equal(collision.params["id"], "P-0001");
  assert.equal(collision.params["reason"], "file_exists");
});

test("createProposal stores valid relations to existing rules", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-A-001");
  createApprovedRule(fixture.paths, "REG-B-001");
  const created = propose(fixture.paths, {
    ...BASE_CREATE,
    ruleId: "REG-C-001",
    relations: [
      { type: "depends_on", target: "REG-A-001" },
      { type: "related_to", target: "REG-B-001" },
    ],
  });
  assert.deepEqual(
    created.relations?.map((relation) => [relation.type, relation.target]),
    [
      ["depends_on", "REG-A-001"],
      ["related_to", "REG-B-001"],
    ],
  );
});

test("createProposal accepts relations to deprecated rules", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-BASE-001");
  proposeAndApprove(fixture.paths, { kind: "deprecate", ruleId: "REG-BASE-001", body: "Obsoleta." });
  const created = propose(fixture.paths, {
    ...BASE_CREATE,
    ruleId: "REG-NEW-001",
    relations: [{ type: "supersedes", target: "REG-BASE-001" }],
  });
  assert.deepEqual(
    created.relations?.map((relation) => [relation.type, relation.target]),
    [["supersedes", "REG-BASE-001"]],
  );
});

test("createProposal rejects relations with missing targets or self references", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-A-001");
  const proposalsBefore = readWorkspaceData(fixture.paths).proposals;
  const broken = requireErr(
    createProposal(
      fixture.paths,
      { ...BASE_CREATE, ruleId: "REG-D-001", relations: [{ type: "depends_on", target: "REG-MISSING-001" }] },
      sequentialDeps,
    ),
  );
  assert.equal(broken.code, ERROR_CODES.brokenRelation);
  assert.equal(broken.params["target"], "REG-MISSING-001");

  const selfReference = requireErr(
    createProposal(
      fixture.paths,
      { ...BASE_CREATE, ruleId: "REG-SELF-001", relations: [{ type: "related_to", target: "REG-SELF-001" }] },
      sequentialDeps,
    ),
  );
  assert.equal(selfReference.code, ERROR_CODES.selfReferencingRelation);
  assert.deepEqual(readWorkspaceData(fixture.paths).proposals, proposalsBefore);
});

test("createProposal rejects duplicate relations and unsupported relation types", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-A-001");
  const proposalsBefore = readWorkspaceData(fixture.paths).proposals;
  const duplicate = requireErr(
    createProposal(
      fixture.paths,
      {
        ...BASE_CREATE,
        ruleId: "REG-DUP-001",
        relations: [
          { type: "depends_on", target: "REG-A-001" },
          { type: "depends_on", target: "REG-A-001" },
        ],
      },
      sequentialDeps,
    ),
  );
  assert.equal(duplicate.code, ERROR_CODES.duplicateRelation);

  const badType = requireErr(
    createProposal(
      fixture.paths,
      { ...BASE_CREATE, ruleId: "REG-TYPE-001", relations: [{ type: "blocks", target: "REG-A-001" }] },
      sequentialDeps,
    ),
  );
  assert.equal(badType.code, ERROR_CODES.invalidRelation);
  assert.equal(badType.params["reason"], VALIDATION_REASONS.unsupportedRelationType);
  assert.deepEqual(readWorkspaceData(fixture.paths).proposals, proposalsBefore);
});
