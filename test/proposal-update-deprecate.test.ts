import assert from "node:assert/strict";
import test from "node:test";

import { approveProposal, createProposal } from "#core/proposals.ts";
import { ERROR_CODES, VALIDATION_REASONS } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  proposeAndApprove,
  readProposalText,
  readWorkspaceData,
  sequentialDeps,
} from "./f4-helpers.ts";
import { makeWorkspace, requireErr, requireOk } from "./helpers.ts";

const BASE_BODY = "Las facturas se emiten el último día hábil de cada mes.";
const UPDATED_BODY =
  "Las facturas se emiten el último día hábil de cada mes.\n\nLos clientes anuales reciben una factura consolidada.";

function createRichRule(fixture: ReturnType<typeof makeWorkspace>): void {
  createApprovedRule(fixture.paths, "REG-BASE-001", "Base", "Contenido base.");
  proposeAndApprove(fixture.paths, {
    kind: "create",
    ruleId: "REG-FAC-001",
    title: "Facturación mensual",
    owner: "Finanzas",
    tags: ["facturacion"],
    scope: ["billing"],
    source: "Política de facturación v1",
    relations: [{ type: "depends_on", target: "REG-BASE-001" }],
    body: BASE_BODY,
  });
}

test("update proposals store the full proposed body, copy the current title and keep omitted fields absent", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture);
  const before = readWorkspaceData(fixture.paths);
  const proposal = propose(fixture.paths, { kind: "update", ruleId: "REG-FAC-001", body: UPDATED_BODY });
  assert.equal(proposal.kind, "update");
  assert.equal(proposal.status, "pending");
  assert.equal(proposal.title, "Facturación mensual");
  assert.equal(proposal.body, UPDATED_BODY);
  assert.equal(proposal.owner, undefined);
  assert.equal(proposal.tags, undefined);
  assert.equal(proposal.scope, undefined);
  assert.equal(proposal.relations, undefined);
  assert.equal(proposal.source, undefined);
  const markdown = readProposalText(fixture.paths, proposal.id);
  assert.match(markdown, /^---\nid: P-0003\nkind: update\nstatus: pending\n/u);
  assert.equal(markdown.includes("\nowner:"), false);
  assert.equal(markdown.includes("\nrelations:"), false);
  const after = readWorkspaceData(fixture.paths);
  assert.deepEqual(after.rules, before.rules);
  assert.equal(after.ledger, before.ledger);
});

test("update proposals keep explicit fields including an empty relations list", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture);
  const proposal = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-FAC-001",
    title: "Facturación de clientes",
    owner: "Cobranzas",
    tags: ["Facturas", "facturas", "cobros"],
    scope: [],
    relations: [],
    source: "Política de facturación v2",
    body: UPDATED_BODY,
  });
  assert.equal(proposal.title, "Facturación de clientes");
  assert.equal(proposal.owner, "Cobranzas");
  assert.deepEqual(proposal.tags, ["Facturas", "cobros"]);
  assert.deepEqual(proposal.scope, []);
  assert.deepEqual(proposal.relations, []);
  assert.equal(proposal.source, "Política de facturación v2");
  assert.match(readProposalText(fixture.paths, proposal.id), /\nrelations: \[\]\n/u);
});

test("update proposals require an existing active rule", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const missing = requireErr(
    createProposal(
      fixture.paths,
      { kind: "update", ruleId: "REG-MISSING-001", body: UPDATED_BODY, author: "tester" },
      sequentialDeps,
    ),
  );
  assert.equal(missing.code, ERROR_CODES.validation);
  assert.equal(missing.params["reason"], VALIDATION_REASONS.ruleNotFound);
  assert.equal(missing.params["field"], "rule_id");

  createApprovedRule(fixture.paths, "REG-FAC-001");
  proposeAndApprove(fixture.paths, { kind: "deprecate", ruleId: "REG-FAC-001", body: "Regla obsoleta." });
  const inactive = requireErr(
    createProposal(
      fixture.paths,
      { kind: "update", ruleId: "REG-FAC-001", body: UPDATED_BODY, author: "tester" },
      sequentialDeps,
    ),
  );
  assert.equal(inactive.code, ERROR_CODES.validation);
  assert.equal(inactive.params["reason"], VALIDATION_REASONS.ruleNotActive);
  assert.equal(inactive.params["id"], "REG-FAC-001");
});

test("update proposals reject changes that leave the rule identical", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture);
  const before = readWorkspaceData(fixture.paths);
  const sameBody = requireErr(
    createProposal(
      fixture.paths,
      { kind: "update", ruleId: "REG-FAC-001", body: BASE_BODY, author: "tester" },
      sequentialDeps,
    ),
  );
  assert.equal(sameBody.code, ERROR_CODES.validation);
  assert.equal(sameBody.params["reason"], VALIDATION_REASONS.noChanges);

  const sameFields = requireErr(
    createProposal(
      fixture.paths,
      {
        kind: "update",
        ruleId: "REG-FAC-001",
        title: "Facturación mensual",
        owner: "Finanzas",
        tags: ["facturacion"],
        scope: ["billing"],
        source: "Política de facturación v1",
        relations: [{ type: "depends_on", target: "REG-BASE-001" }],
        body: BASE_BODY,
        author: "tester",
      },
      sequentialDeps,
    ),
  );
  assert.equal(sameFields.code, ERROR_CODES.validation);
  assert.equal(sameFields.params["reason"], VALIDATION_REASONS.noChanges);
  assert.deepEqual(readWorkspaceData(fixture.paths).proposals, before.proposals);
});

test("update proposals reject broken and self-referencing relations", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture);
  const broken = requireErr(
    createProposal(
      fixture.paths,
      {
        kind: "update",
        ruleId: "REG-FAC-001",
        relations: [{ type: "refines", target: "REG-MISSING-001" }],
        body: UPDATED_BODY,
        author: "tester",
      },
      sequentialDeps,
    ),
  );
  assert.equal(broken.code, ERROR_CODES.brokenRelation);
  assert.equal(broken.params["target"], "REG-MISSING-001");

  const selfReference = requireErr(
    createProposal(
      fixture.paths,
      {
        kind: "update",
        ruleId: "REG-FAC-001",
        relations: [{ type: "related_to", target: "REG-FAC-001" }],
        body: UPDATED_BODY,
        author: "tester",
      },
      sequentialDeps,
    ),
  );
  assert.equal(selfReference.code, ERROR_CODES.selfReferencingRelation);
});

test("update proposals reject duplicate relations and accept valid replacements", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture);
  const duplicate = requireErr(
    createProposal(
      fixture.paths,
      {
        kind: "update",
        ruleId: "REG-FAC-001",
        relations: [
          { type: "refines", target: "REG-BASE-001" },
          { type: "refines", target: "REG-BASE-001" },
        ],
        body: UPDATED_BODY,
        author: "tester",
      },
      sequentialDeps,
    ),
  );
  assert.equal(duplicate.code, ERROR_CODES.duplicateRelation);
  const valid = propose(fixture.paths, {
    kind: "update",
    ruleId: "REG-FAC-001",
    relations: [{ type: "refines", target: "REG-BASE-001" }],
    body: UPDATED_BODY,
  });
  assert.equal(valid.relations?.[0]?.target, "REG-BASE-001");
});

test("deprecate proposals accept an optional reason and keep the current title", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createRichRule(fixture);
  const before = readWorkspaceData(fixture.paths);
  const proposal = propose(fixture.paths, {
    kind: "deprecate",
    ruleId: "REG-FAC-001",
    body: "Sustituida por la política v2.",
  });
  assert.equal(proposal.kind, "deprecate");
  assert.equal(proposal.status, "pending");
  assert.equal(proposal.title, "Facturación mensual");
  assert.equal(proposal.body, "Sustituida por la política v2.");
  assert.equal(proposal.owner, undefined);
  assert.equal(proposal.relations, undefined);
  assert.deepEqual(readWorkspaceData(fixture.paths).rules, before.rules);
  assert.equal(readWorkspaceData(fixture.paths).ledger, before.ledger);
});

test("deprecate proposals require an existing active rule and accept an empty body", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const missing = requireErr(
    createProposal(fixture.paths, { kind: "deprecate", ruleId: "REG-MISSING-001", author: "tester" }, sequentialDeps),
  );
  assert.equal(missing.code, ERROR_CODES.validation);
  assert.equal(missing.params["reason"], VALIDATION_REASONS.ruleNotFound);

  createApprovedRule(fixture.paths, "REG-FAC-001");
  const proposal = propose(fixture.paths, { kind: "deprecate", ruleId: "REG-FAC-001" });
  assert.equal(proposal.body, "");
  assert.equal(proposal.title, "Facturación mensual");
  requireOk(approveProposal(fixture.paths, { proposalId: proposal.id, by: "Ana Pérez" }, sequentialDeps));
  const inactive = requireErr(
    createProposal(fixture.paths, { kind: "deprecate", ruleId: "REG-FAC-001", author: "tester" }, sequentialDeps),
  );
  assert.equal(inactive.code, ERROR_CODES.validation);
  assert.equal(inactive.params["reason"], VALIDATION_REASONS.ruleNotActive);
});
