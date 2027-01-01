import assert from "node:assert/strict";
import test from "node:test";

import { parseProposal, parseRule, proposalToMarkdown, ruleToMarkdown } from "#core/rules.ts";

import { requireOk } from "./helpers.ts";

test("unknown __proto__ fields survive parsing and canonical serialization without polluting prototypes", () => {
  const ruleSource = `---
id: REG-PROTO-001
title: Regla con campo prototipo
status: active
version: 1
owner: Finanzas
tags: []
scope: []
updated_at: "2027-01-01"
approved_by: "Ronald M."
__proto__:
  polluted: true
---

Cuerpo de la regla.
`;
  const rule = requireOk(parseRule(ruleSource));
  assert.equal(Object.hasOwn(rule.extra, "__proto__"), true);
  assert.equal("polluted" in {}, false);
  const ruleOutput = ruleToMarkdown(rule);
  assert.match(ruleOutput, /__proto__:\n  polluted: true\n/u);
  const reparsedRule = requireOk(parseRule(ruleOutput));
  assert.equal(Object.hasOwn(reparsedRule.extra, "__proto__"), true);
  assert.equal(ruleToMarkdown(reparsedRule), ruleOutput);

  const proposalSource = `---
id: P-0001
kind: create
status: pending
rule_id: REG-PROTO-001
title: Propuesta con campo prototipo
author: agente
created_at: "2027-01-01T05:00:00.000Z"
owner: Finanzas
__proto__:
  polluted: true
---

Contenido de la propuesta.
`;
  const proposal = requireOk(parseProposal(proposalSource));
  assert.equal(Object.hasOwn(proposal.extra, "__proto__"), true);
  assert.equal("polluted" in {}, false);
  const proposalOutput = proposalToMarkdown(proposal);
  assert.match(proposalOutput, /__proto__:\n  polluted: true\n/u);
  const reparsedProposal = requireOk(parseProposal(proposalOutput));
  assert.equal(Object.hasOwn(reparsedProposal.extra, "__proto__"), true);
  assert.equal(proposalToMarkdown(reparsedProposal), proposalOutput);
});
