import assert from "node:assert/strict";
import test from "node:test";

import type { Deps } from "#core/deps.ts";
import { parseProposalId } from "#core/ids.ts";
import { createProposal, listProposals, reviewProposal } from "#core/proposals.ts";
import { ERROR_CODES, VALIDATION_REASONS } from "#core/types.ts";

import { createApprovedRule, propose, proposeAndApprove, proposeAndReject, readWorkspaceData } from "./f4-helpers.ts";
import { fixedDeps, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

const BASE_BODY = "Las facturas se emiten el último día hábil de cada mes.";
const UPDATED_BODY =
  "Las facturas se emiten el último día hábil de cada mes.\n\nLos clientes anuales reciben una factura consolidada.";

function seedProposalHistory(paths: Parameters<typeof createApprovedRule>[0]) {
  createApprovedRule(paths, "REG-A-001", "Regla A", "Contenido A.");
  proposeAndReject(
    paths,
    {
      kind: "create",
      ruleId: "REG-B-001",
      title: "Regla B",
      owner: "Ventas",
      body: "Contenido B.",
    },
    "Rechazada",
  );
  return propose(paths, {
    kind: "create",
    ruleId: "REG-C-001",
    title: "Regla C",
    owner: "Ventas",
    body: "Contenido C.",
  });
}

function proposeAtTimestamp(
  paths: Parameters<typeof createApprovedRule>[0],
  proposalId: string,
  createdAt: string,
  ordinal: number,
) {
  const deps: Deps = {
    ...fixedDeps,
    nowIso: () => createdAt,
    nextProposalId: () => requireOk(parseProposalId(proposalId)),
  };
  return requireOk(
    createProposal(
      paths,
      {
        kind: "create",
        ruleId: `REG-TIME-00${ordinal}`,
        title: `Tiempo ${ordinal}`,
        owner: "Ventas",
        body: "Contenido.",
        author: "tester",
      },
      deps,
    ),
  );
}

test("listProposals filters by status and omits absent decision fields from pending summaries", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const empty = requireOk(listProposals(fixture.paths));
  assert.deepEqual(empty, { total: 0, proposals: [] });
  const third = seedProposalHistory(fixture.paths);
  const pending = requireOk(listProposals(fixture.paths));
  assert.equal(pending.total, 1);
  assert.equal(pending.proposals.length, 1);
  assert.equal(pending.proposals[0]?.id, third.id);
  assert.equal(pending.proposals[0]?.status, "pending");
  assert.equal(pending.proposals[0]?.ruleId, "REG-C-001");
  assert.equal(Object.hasOwn(pending.proposals[0] ?? {}, "decidedBy"), false);

  const rejected = requireOk(listProposals(fixture.paths, { status: "rejected" }));
  assert.equal(rejected.total, 1);
  assert.deepEqual(
    rejected.proposals.map((summary) => summary.id),
    ["P-0002"],
  );
  assert.equal(rejected.proposals[0]?.decidedBy, "Ana Pérez");
  assert.equal(rejected.proposals[0]?.decisionNote, "Rechazada");

  const approved = requireOk(listProposals(fixture.paths, { status: "approved" }));
  assert.equal(approved.total, 1);
  assert.equal(approved.proposals[0]?.id, "P-0001");
});

test("listProposals returns the full oldest-first list with limit applied to the returned page", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  seedProposalHistory(fixture.paths);
  const all = requireOk(listProposals(fixture.paths, { status: "all", limit: 2 }));
  assert.equal(all.total, 3);
  assert.deepEqual(
    all.proposals.map((summary) => summary.id),
    ["P-0001", "P-0002"],
  );
});

test("listProposals returns offset pages while keeping the filtered total", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const ids: string[] = [];
  for (let index = 1; index <= 5; index += 1) {
    ids.push(
      propose(fixture.paths, {
        kind: "create",
        ruleId: `REG-PAGE-${index}-001`,
        title: `Regla ${index}`,
        owner: "Ventas",
        body: `Contenido ${index}.`,
      }).id,
    );
  }
  const middle = requireOk(listProposals(fixture.paths, { status: "pending", limit: 2, offset: 2 }));
  assert.equal(middle.total, 5);
  assert.deepEqual(
    middle.proposals.map((summary) => summary.id),
    ids.slice(2, 4),
  );
  const tail = requireOk(listProposals(fixture.paths, { status: "pending", limit: 2, offset: 4 }));
  assert.equal(tail.total, 5);
  assert.deepEqual(
    tail.proposals.map((summary) => summary.id),
    ids.slice(4),
  );
  const beyond = requireOk(listProposals(fixture.paths, { status: "pending", offset: 5 }));
  assert.deepEqual(beyond, { total: 5, proposals: [] });
});

test("listProposals validates status and limit values", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const badStatus = requireErr(listProposals(fixture.paths, { status: "unknown" as never }));
  assert.equal(badStatus.code, ERROR_CODES.validation);
  assert.equal(badStatus.params["field"], "status");
  assert.equal(badStatus.params["reason"], VALIDATION_REASONS.invalidField);
  for (const limit of [0, 51, 1.5]) {
    const error = requireErr(listProposals(fixture.paths, { limit }));
    assert.equal(error.code, ERROR_CODES.validation);
    assert.equal(error.params["field"], "limit");
    assert.equal(error.params["reason"], VALIDATION_REASONS.invalidField);
  }
  for (const offset of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const error = requireErr(listProposals(fixture.paths, { offset }));
    assert.equal(error.code, ERROR_CODES.validation);
    assert.equal(error.params["field"], "offset");
    assert.equal(error.params["reason"], VALIDATION_REASONS.invalidField);
  }
});

test("listProposals compares created_at instants and uses id as the tie-breaker", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  proposeAtTimestamp(fixture.paths, "P-0001", "2027-01-01T05:10:00Z", 1);
  proposeAtTimestamp(fixture.paths, "P-0002", "2027-01-01T05:10:00.000Z", 2);
  proposeAtTimestamp(fixture.paths, "P-0003", "2027-01-01T05:10:00.500Z", 3);
  const all = requireOk(listProposals(fixture.paths, { status: "all" }));
  assert.deepEqual(
    all.proposals.map((summary) => summary.id),
    ["P-0001", "P-0002", "P-0003"],
  );
});

test("listProposals orders proposals by creation timestamp and then id", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-T1-001",
    title: "T1",
    owner: "Ventas",
    body: "Contenido.",
  });
  propose(fixture.paths, {
    kind: "create",
    ruleId: "REG-T2-001",
    title: "T2",
    owner: "Ventas",
    body: "Contenido.",
  });
  const all = requireOk(listProposals(fixture.paths, { status: "all" }));
  assert.deepEqual(
    all.proposals.map((summary) => summary.id),
    ["P-0001", "P-0002"],
  );
  assert.equal((all.proposals[0]?.createdAt ?? "z") <= (all.proposals[1]?.createdAt ?? ""), true);
});

test("reviewProposal returns the full proposal plus current body and localized diff labels for updates", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  proposeAndApprove(fixture.paths, {
    kind: "create",
    ruleId: "REG-FAC-001",
    title: "Facturación mensual",
    owner: "Finanzas",
    body: BASE_BODY,
  });
  const update = propose(fixture.paths, { kind: "update", ruleId: "REG-FAC-001", body: UPDATED_BODY });
  const before = readWorkspaceData(fixture.paths);
  const review = requireOk(
    reviewProposal(fixture.paths, {
      proposalId: update.id,
      diffLabels: { fromLabel: "actual", toLabel: "propuesto" },
    }),
  );
  assert.equal(review.proposal.id, update.id);
  assert.equal(review.proposal.status, "pending");
  assert.equal(review.proposal.body, UPDATED_BODY);
  assert.equal(review.currentRule?.id, "REG-FAC-001");
  assert.equal(review.currentRule?.version, 1);
  assert.equal(review.currentRule?.status, "active");
  assert.equal(review.currentBody, BASE_BODY);
  assert.match(review.diff ?? "", /^--- actual\n\+\+\+ propuesto\n@@ /u);
  assert.match(review.diff ?? "", /\+Los clientes anuales reciben una factura consolidada\./u);
  assert.deepEqual(readWorkspaceData(fixture.paths), before);
});

test("reviewProposal returns create proposals without diff and deprecate proposals without diff", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const create = proposeAndApprove(fixture.paths, {
    kind: "create",
    ruleId: "REG-FAC-001",
    title: "Facturación mensual",
    owner: "Finanzas",
    body: BASE_BODY,
  });
  const reviewedCreate = requireOk(reviewProposal(fixture.paths, { proposalId: create.proposal.id }));
  assert.equal(reviewedCreate.proposal.kind, "create");
  assert.equal(reviewedCreate.proposal.status, "approved");
  assert.equal(reviewedCreate.currentRule?.id, "REG-FAC-001");
  assert.equal(reviewedCreate.diff, undefined);

  const deprecate = propose(fixture.paths, { kind: "deprecate", ruleId: "REG-FAC-001", body: "Motivo." });
  const reviewedDeprecate = requireOk(reviewProposal(fixture.paths, { proposalId: deprecate.id }));
  assert.equal(reviewedDeprecate.proposal.kind, "deprecate");
  assert.equal(reviewedDeprecate.currentRule?.status, "active");
  assert.equal(reviewedDeprecate.currentBody, BASE_BODY);
  assert.equal(reviewedDeprecate.diff, undefined);
});

test("reviewProposal returns proposal not found and validation errors for bad ids", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  createApprovedRule(fixture.paths, "REG-FAC-001");
  const missing = requireErr(reviewProposal(fixture.paths, { proposalId: "P-9999" }));
  assert.equal(missing.code, ERROR_CODES.proposalNotFound);
  assert.equal(missing.params["id"], "P-9999");
  const malformed = requireErr(reviewProposal(fixture.paths, { proposalId: "P-1" }));
  assert.equal(malformed.code, ERROR_CODES.validation);
  assert.equal(malformed.params["reason"], VALIDATION_REASONS.invalidProposalId);
});
