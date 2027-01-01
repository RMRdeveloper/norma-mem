import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";

import { runCheck } from "#core/check.ts";
import { serializeFrontmatter } from "#core/frontmatter.ts";
import { parseProposal } from "#core/proposal-document.ts";
import { proposalToMarkdown } from "#core/proposal-format.ts";
import { approveProposal, createProposal, rejectProposal } from "#core/proposals.ts";
import { CONFLICT_REASONS, STALE_REASONS } from "#core/reasons.ts";
import { ruleSha256 } from "#core/rule-build.ts";
import { parseRule, ruleToMarkdown } from "#core/rule-document.ts";
import { readLedgerLines } from "#core/store.ts";
import { ERROR_CODES, VALIDATION_REASONS, type ProposalKind, type WorkspacePaths } from "#core/types.ts";

import {
  createApprovedRule,
  propose,
  readProposalText,
  readRuleText,
  readWorkspaceData,
  sequentialDeps,
  writeProposalText,
  writeRuleText,
} from "./f4-helpers.ts";
import { FIXED_NOW_ISO, makeWorkspace, requireErr, requireOk } from "./helpers.ts";

function assertNoDecisionLeftovers(paths: WorkspacePaths): void {
  const leftovers = readdirSync(paths.normaDir).filter(
    (name) => name === ".decision.lock" || name === ".decision-pending.json" || name.includes(".tmp"),
  );
  assert.deepEqual(leftovers, []);
}

function proposalFields(kind: ProposalKind): Record<string, unknown> {
  return {
    id: "P-0001",
    kind,
    status: "pending",
    rule_id: "REG-BASE-001",
    title: "Base",
    author: "tester",
    created_at: FIXED_NOW_ISO,
    ...(kind === "create" ? { owner: "Ventas" } : {}),
  };
}

function parseProposalWithBase(kind: ProposalKind, base: Readonly<Record<string, unknown>>) {
  const body = kind === "create" ? "Contenido." : "Contenido actualizado.";
  return parseProposal(serializeFrontmatter({ ...proposalFields(kind), ...base }, body));
}

function stripBaseFields(paths: WorkspacePaths, proposalId: string): void {
  const markdown = readProposalText(paths, proposalId)
    .replace(/^base_version:.*\n/mu, "")
    .replace(/^base_sha256:.*\n/mu, "");
  writeProposalText(paths, `${proposalId}.md`, markdown);
}

test("create proposals omit base fields and update/deprecate capture version and canonical hash", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  const created = propose(paths, {
    kind: "create",
    ruleId: "REG-BASE-001",
    title: "Base",
    owner: "Ventas",
    body: "Contenido base.",
  });
  assert.equal(created.base_version, undefined);
  assert.equal(created.base_sha256, undefined);
  const createdMarkdown = readProposalText(paths, created.id);
  assert.equal(createdMarkdown.includes("base_version"), false);
  assert.equal(createdMarkdown.includes("base_sha256"), false);
  requireOk(approveProposal(paths, { proposalId: created.id, by: "Ana Pérez" }, sequentialDeps));
  const rule = requireOk(parseRule(readRuleText(paths, "REG-BASE-001")));
  const expectedHash = ruleSha256(rule);
  const ledger = JSON.parse(readLedgerLines(paths).at(-1) ?? "{}") as { readonly rule_sha256?: string };
  assert.equal(ledger.rule_sha256, expectedHash);
  const update = propose(paths, { kind: "update", ruleId: "REG-BASE-001", body: "Contenido nuevo." });
  const deprecate = propose(paths, { kind: "deprecate", ruleId: "REG-BASE-001", body: "Obsoleta." });
  for (const proposal of [update, deprecate]) {
    assert.equal(proposal.base_version, 1);
    assert.equal(proposal.base_sha256, expectedHash);
    const markdown = readProposalText(paths, proposal.id);
    assert.match(markdown, /\nbase_version: 1\n/u);
    assert.match(markdown, new RegExp(`\\nbase_sha256: ${expectedHash}\\n`, "u"));
  }
  assert.equal(ruleSha256(rule), expectedHash);
});

test("proposal frontmatter validates base fields as a pair with strict hash and version bounds", () => {
  const hash = "a".repeat(64);
  const invalidCases = [
    { name: "version without hash", kind: "update", base: { base_version: 1 }, field: "base_sha256" },
    { name: "hash without version", kind: "update", base: { base_sha256: hash }, field: "base_version" },
    { name: "zero version", kind: "update", base: { base_version: 0, base_sha256: hash }, field: "base_version" },
    {
      name: "fractional version",
      kind: "update",
      base: { base_version: 1.5, base_sha256: hash },
      field: "base_version",
    },
    {
      name: "uppercase hash",
      kind: "update",
      base: { base_version: 1, base_sha256: "A".repeat(64) },
      field: "base_sha256",
    },
    {
      name: "short hash",
      kind: "update",
      base: { base_version: 1, base_sha256: "a".repeat(63) },
      field: "base_sha256",
    },
    { name: "create with base", kind: "create", base: { base_version: 1, base_sha256: hash }, field: "base_version" },
  ] as const;
  for (const invalidCase of invalidCases) {
    const error = requireErr(parseProposalWithBase(invalidCase.kind, invalidCase.base));
    assert.equal(error.code, ERROR_CODES.validation, invalidCase.name);
    assert.equal(error.params["field"], invalidCase.field, invalidCase.name);
    assert.equal(error.params["reason"], VALIDATION_REASONS.invalidField, invalidCase.name);
  }
  const valid = requireOk(parseProposalWithBase("update", { base_version: 2, base_sha256: hash }));
  assert.equal(valid.base_version, 2);
  assert.equal(valid.base_sha256, hash);
  assert.match(proposalToMarkdown(valid), /\nbase_version: 2\n/u);
  const legacy = requireOk(parseProposalWithBase("update", {}));
  assert.equal(legacy.base_version, undefined);
  assert.equal(legacy.base_sha256, undefined);
});

test("two updates from the same v1 approve the first as v2 and reject the second as stale", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  createApprovedRule(paths, "REG-RACE-001");
  const first = propose(paths, { kind: "update", ruleId: "REG-RACE-001", body: "Primer cambio." });
  const second = propose(paths, { kind: "update", ruleId: "REG-RACE-001", body: "Segundo cambio." });
  assert.equal(first.base_version, 1);
  assert.equal(second.base_version, 1);
  assert.equal(second.base_sha256, first.base_sha256);
  const approved = requireOk(approveProposal(paths, { proposalId: first.id, by: "Ana Pérez" }, sequentialDeps));
  assert.equal(approved.ruleVersion, 2);
  const currentRule = requireOk(parseRule(readRuleText(paths, "REG-RACE-001")));
  const before = readWorkspaceData(paths);
  const stale = requireErr(approveProposal(paths, { proposalId: second.id, by: "Ana Pérez" }, sequentialDeps));
  assert.equal(stale.code, ERROR_CODES.staleProposal);
  assert.equal(stale.params["id"], second.id);
  assert.equal(stale.params["reason"], STALE_REASONS.versionMismatch);
  assert.equal(stale.params["base_version"], 1);
  assert.equal(stale.params["base_sha256"], second.base_sha256);
  assert.equal(stale.params["current_version"], 2);
  assert.equal(stale.params["current_sha256"], ruleSha256(currentRule));
  assert.notEqual(stale.params["base_sha256"], stale.params["current_sha256"]);
  assert.deepEqual(readWorkspaceData(paths), before);
  assert.equal(requireOk(parseProposal(readProposalText(paths, second.id))).status, "pending");
  assert.equal(readLedgerLines(paths).length, 2);
  assertNoDecisionLeftovers(paths);
  assert.equal(runCheck(paths).ok, true);
});

test("update and deprecate from the same base are mutually exclusive", (t) => {
  const updateFirst = makeWorkspace();
  const deprecateFirst = makeWorkspace();
  t.after(() => {
    updateFirst.cleanup();
    deprecateFirst.cleanup();
  });
  createApprovedRule(updateFirst.paths, "REG-SAME-001");
  const update = propose(updateFirst.paths, { kind: "update", ruleId: "REG-SAME-001", body: "Cambio." });
  const deprecate = propose(updateFirst.paths, {
    kind: "deprecate",
    ruleId: "REG-SAME-001",
    body: "Baja.",
  });
  assert.equal(update.base_version, deprecate.base_version);
  assert.equal(update.base_sha256, deprecate.base_sha256);
  requireOk(approveProposal(updateFirst.paths, { proposalId: update.id, by: "Ana Pérez" }, sequentialDeps));
  const beforeUpdate = readWorkspaceData(updateFirst.paths);
  const staleDeprecate = requireErr(
    approveProposal(updateFirst.paths, { proposalId: deprecate.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(staleDeprecate.code, ERROR_CODES.staleProposal);
  assert.equal(staleDeprecate.params["reason"], STALE_REASONS.versionMismatch);
  assert.equal(staleDeprecate.params["current_version"], 2);
  assert.deepEqual(readWorkspaceData(updateFirst.paths), beforeUpdate);

  createApprovedRule(deprecateFirst.paths, "REG-SAME-001");
  const pendingUpdate = propose(deprecateFirst.paths, {
    kind: "update",
    ruleId: "REG-SAME-001",
    body: "Cambio tardío.",
  });
  const approvedDeprecate = propose(deprecateFirst.paths, {
    kind: "deprecate",
    ruleId: "REG-SAME-001",
    body: "Baja.",
  });
  requireOk(
    approveProposal(deprecateFirst.paths, { proposalId: approvedDeprecate.id, by: "Ana Pérez" }, sequentialDeps),
  );
  const beforeDeprecate = readWorkspaceData(deprecateFirst.paths);
  const inactive = requireErr(
    approveProposal(deprecateFirst.paths, { proposalId: pendingUpdate.id, by: "Ana Pérez" }, sequentialDeps),
  );
  assert.equal(inactive.code, ERROR_CODES.validation);
  assert.equal(inactive.params["reason"], VALIDATION_REASONS.ruleNotActive);
  assert.deepEqual(readWorkspaceData(deprecateFirst.paths), beforeDeprecate);
  assert.match(readRuleText(deprecateFirst.paths, "REG-SAME-001"), /status: deprecated/u);
});

test("legacy pending update and deprecate without base fail with base_missing", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  createApprovedRule(paths, "REG-LEGACY-001");
  const update = propose(paths, { kind: "update", ruleId: "REG-LEGACY-001", body: "Cambio." });
  const deprecate = propose(paths, { kind: "deprecate", ruleId: "REG-LEGACY-001", body: "Baja." });
  stripBaseFields(paths, update.id);
  stripBaseFields(paths, deprecate.id);
  const rule = requireOk(parseRule(readRuleText(paths, "REG-LEGACY-001")));
  const currentHash = ruleSha256(rule);
  for (const proposalId of [update.id, deprecate.id]) {
    const before = readWorkspaceData(paths);
    const stale = requireErr(approveProposal(paths, { proposalId, by: "Ana Pérez" }, sequentialDeps));
    assert.equal(stale.code, ERROR_CODES.staleProposal);
    assert.equal(stale.params["id"], proposalId);
    assert.equal(stale.params["reason"], STALE_REASONS.baseMissing);
    assert.equal(stale.params["current_version"], 1);
    assert.equal(stale.params["current_sha256"], currentHash);
    assert.equal(Object.hasOwn(stale.params, "base_version"), false);
    assert.equal(Object.hasOwn(stale.params, "base_sha256"), false);
    assert.deepEqual(readWorkspaceData(paths), before);
    assert.equal(requireOk(parseProposal(readProposalText(paths, proposalId))).status, "pending");
    assertNoDecisionLeftovers(paths);
  }
  requireOk(rejectProposal(paths, { proposalId: update.id, by: "Ana Pérez", reason: "Obsoleta." }, sequentialDeps));
  assert.equal(requireOk(parseProposal(readProposalText(paths, update.id))).status, "rejected");
  assert.equal(readLedgerLines(paths).length, 2);
  assert.equal(runCheck(paths).ok, true);
});

test("an active rule edited without a version bump fails approval with content_mismatch", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  createApprovedRule(paths, "REG-CONTENT-001");
  const update = propose(paths, { kind: "update", ruleId: "REG-CONTENT-001", body: "Cambio propuesto." });
  const currentRule = requireOk(parseRule(readRuleText(paths, "REG-CONTENT-001")));
  const alteredRule = { ...currentRule, body: "Contenido editado a mano." };
  writeRuleText(paths, "REG-CONTENT-001.md", ruleToMarkdown(alteredRule));
  const before = readWorkspaceData(paths);
  const stale = requireErr(approveProposal(paths, { proposalId: update.id, by: "Ana Pérez" }, sequentialDeps));
  assert.equal(stale.code, ERROR_CODES.staleProposal);
  assert.equal(stale.params["reason"], STALE_REASONS.contentMismatch);
  assert.equal(stale.params["base_version"], 1);
  assert.equal(stale.params["current_version"], 1);
  assert.equal(stale.params["base_sha256"], update.base_sha256);
  assert.equal(stale.params["current_sha256"], ruleSha256(requireOk(parseRule(ruleToMarkdown(alteredRule)))));
  assert.notEqual(stale.params["base_sha256"], stale.params["current_sha256"]);
  assert.deepEqual(readWorkspaceData(paths), before);
  assertNoDecisionLeftovers(paths);
});

test("two create proposals for the same rule return conflicto_id without corrupting memory", (t) => {
  const fixture = makeWorkspace();
  t.after(fixture.cleanup);
  const { paths } = fixture;
  const input = { kind: "create", ruleId: "REG-DUP-001", title: "Duplicada", owner: "Ventas" } as const;
  const first = requireOk(
    createProposal(paths, { ...input, body: "Primera versión.", author: "tester" }, sequentialDeps),
  );
  const before = readWorkspaceData(paths);
  const second = requireErr(
    createProposal(paths, { ...input, body: "Segunda versión.", author: "tester" }, sequentialDeps),
  );
  assert.equal(second.code, ERROR_CODES.idConflict);
  assert.equal(second.params["id"], "REG-DUP-001");
  assert.equal(second.params["reason"], CONFLICT_REASONS.pendingDuplicate);
  assert.deepEqual(readWorkspaceData(paths), before);
  requireOk(approveProposal(paths, { proposalId: first.id, by: "Ana Pérez" }, sequentialDeps));
  const afterApproval = readWorkspaceData(paths);
  const third = requireErr(
    createProposal(paths, { ...input, body: "Tercera versión.", author: "tester" }, sequentialDeps),
  );
  assert.equal(third.code, ERROR_CODES.idConflict);
  assert.equal(third.params["reason"], CONFLICT_REASONS.ruleExists);
  assert.deepEqual(readWorkspaceData(paths), afterApproval);
  assert.equal(runCheck(paths).ok, true);
});
