import assert from "node:assert/strict";
import test from "node:test";

import { getMessages } from "#i18n/index.ts";

import { createApprovedRule } from "./f4-helpers.ts";
import { makeWorkspace } from "./helpers.ts";
import { callToolJson, connectMcp } from "./mcp-helpers.ts";

interface Proposed {
  readonly proposal_id: string;
  readonly status: string;
  readonly kind: string;
  readonly rule_id: string;
}

interface Reviewed {
  readonly proposal: {
    readonly id: string;
    readonly kind: string;
    readonly title: string;
    readonly author: string;
    readonly rationale?: string;
    readonly body: string;
    readonly owner?: string;
    readonly tags?: readonly string[];
    readonly scope?: readonly string[];
    readonly relations?: readonly unknown[];
    readonly source?: string;
  };
  readonly current_rule?: { readonly id: string; readonly version: number; readonly status: string };
  readonly diff?: string;
  readonly review_token: string;
}

interface ApprovedDeprecation {
  readonly status: string;
  readonly rule_version: number;
  readonly ledger_seq: number;
  readonly message: string;
}

interface RuleDetail {
  readonly meta: {
    readonly status: string;
    readonly version: number;
    readonly title: string;
    readonly owner: string;
    readonly tags: readonly string[];
    readonly scope: readonly string[];
    readonly relations: readonly { readonly type: string; readonly target: string }[];
    readonly source: string | null;
    readonly approved_by: string;
  };
  readonly body: string;
}

function assertDeprecateReview(reviewed: Reviewed): void {
  assert.equal(reviewed.proposal.kind, "deprecate");
  assert.equal(reviewed.proposal.title, "Base");
  assert.equal(reviewed.proposal.author, "MCP Tester");
  assert.equal(reviewed.proposal.rationale, "Motivo permitido.");
  assert.equal(reviewed.proposal.body, "Motivo real de deprecación.");
  for (const field of ["owner", "tags", "scope", "relations", "source"]) {
    assert.equal(Object.hasOwn(reviewed.proposal, field), false, field);
  }
  assert.equal(reviewed.current_rule?.id, "REG-BASE-001");
  assert.equal(reviewed.current_rule?.version, 1);
  assert.equal(reviewed.current_rule?.status, "active");
  assert.equal(Object.hasOwn(reviewed, "diff"), false);
}

function assertDeprecatedRule(rule: RuleDetail): void {
  assert.equal(rule.meta.status, "deprecated");
  assert.equal(rule.meta.version, 2);
  assert.equal(rule.meta.title, "Base");
  assert.equal(rule.meta.approved_by, "Ana Pérez");
  assert.equal(rule.body, "Contenido base.");
}

test("norma_propose_change deprecate ignores metadata, resolves author from env, and approval preserves the rule", async (t) => {
  const fixture = makeWorkspace({ locale: "es" });
  createApprovedRule(fixture.paths, "REG-BASE-001", "Base", "Contenido base.");
  const session = await connectMcp({ cwd: fixture.root, env: { NORMA_AUTHOR: "MCP Tester" } });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const created = await callToolJson<Proposed>(session, "norma_propose_change", {
    kind: "deprecate",
    rule_id: "REG-BASE-001",
    title: "Título intruso",
    owner: "Owner intruso",
    tags: ["tag-intrusa"],
    scope: ["scope-intruso"],
    relations: [{ type: "related_to", target: "REG-BASE-001" }],
    source: "Fuente intrusa",
    rationale: "Motivo permitido.",
    body: "Motivo real de deprecación.",
  });
  assert.equal(created.proposal_id, "P-0002");
  assert.equal(created.kind, "deprecate");
  assert.equal(created.status, "pending");
  const reviewed = await callToolJson<Reviewed>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  assertDeprecateReview(reviewed);

  const approved = await callToolJson<ApprovedDeprecation>(session, "norma_approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    review_token: reviewed.review_token,
    confirm: true,
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.rule_version, 2);
  assert.equal(approved.ledger_seq, 2);
  assert.equal(approved.message, "Regla REG-BASE-001 deprecada a v2 y registrada en el ledger (seq 2).");
  const rule = await callToolJson<RuleDetail>(session, "norma_get_rule", { rule_id: "REG-BASE-001" });
  assertDeprecatedRule(rule);
  const checked = await callToolJson<{ readonly ok: boolean }>(session, "norma_check");
  assert.equal(checked.ok, true);
});

test("approving a deprecate proposal in en-US reports the deprecated message", async (t) => {
  const fixture = makeWorkspace({ locale: "en-US" });
  createApprovedRule(fixture.paths, "REG-EN-001", "Base rule", "Base content.");
  const session = await connectMcp({ cwd: fixture.root });
  t.after(async () => {
    await session.close();
    fixture.cleanup();
  });
  const created = await callToolJson<Proposed>(session, "norma_propose_change", {
    kind: "deprecate",
    rule_id: "REG-EN-001",
    body: "Retiring the rule.",
  });
  assert.equal(created.proposal_id, "P-0002");
  const reviewed = await callToolJson<Reviewed>(session, "norma_review_proposal", { proposal_id: "P-0002" });
  const approved = await callToolJson<ApprovedDeprecation>(session, "norma_approve_proposal", {
    proposal_id: "P-0002",
    approved_by: "Ana Pérez",
    review_token: reviewed.review_token,
    confirm: true,
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.rule_version, 2);
  assert.equal(approved.ledger_seq, 2);
  assert.equal(approved.message, "Rule REG-EN-001 deprecated at v2 and recorded in the ledger (seq 2).");
});

test("approve.done messages distinguish deprecate from create and update in both catalogs", () => {
  const es = getMessages("es").mcp.approve.done;
  const en = getMessages("en-US").mcp.approve.done;
  const base = { ruleId: "REG-X-001", ruleVersion: 2, ledgerSeq: 7 } as const;
  assert.equal(es({ ...base, kind: "create" }), "Regla REG-X-001 creada en v2 y registrada en el ledger (seq 7).");
  assert.equal(es({ ...base, kind: "update" }), "Regla REG-X-001 actualizada a v2 y registrada en el ledger (seq 7).");
  assert.equal(es({ ...base, kind: "deprecate" }), "Regla REG-X-001 deprecada a v2 y registrada en el ledger (seq 7).");
  assert.equal(en({ ...base, kind: "create" }), "Rule REG-X-001 created at v2 and recorded in the ledger (seq 7).");
  assert.equal(en({ ...base, kind: "update" }), "Rule REG-X-001 updated to v2 and recorded in the ledger (seq 7).");
  assert.equal(
    en({ ...base, kind: "deprecate" }),
    "Rule REG-X-001 deprecated at v2 and recorded in the ledger (seq 7).",
  );
  assert.notEqual(es({ ...base, kind: "deprecate" }), es({ ...base, kind: "update" }));
  assert.notEqual(en({ ...base, kind: "deprecate" }), en({ ...base, kind: "update" }));
});
