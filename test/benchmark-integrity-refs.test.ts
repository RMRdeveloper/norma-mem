import assert from "node:assert/strict";
import test from "node:test";

import { resolveExpectedIssues } from "../scripts/benchmark/integrity-refs.ts";
import { collectProposalIdFields } from "../scripts/benchmark/validate-integrity-helpers.ts";
import { containsProposalIdLiteral, createValidation } from "../scripts/benchmark/validation-types.ts";

test("literal P-XXXX ids are allowed only in the INT-19 corrupt injection", () => {
  const fixtureErrors = createValidation();
  collectProposalIdFields(
    {
      description: "usa P-0003",
      mutations: [{ op: "write_file", path: "norma/proposals/P-0003.md", content: "P-0003" }],
    },
    "",
    fixtureErrors,
    "CASE-X",
  );
  assert.equal(fixtureErrors.errors.length, 3);
  assert.match(fixtureErrors.errors[0]?.message ?? "", /description/u);
  const int19Errors = createValidation();
  collectProposalIdFields(
    {
      mutations: [{ op: "write_file", path: "norma/proposals/P-0003.md", content: "id: P-0003" }],
      expected: { expected_errors: [{ code: "propuesta_invalida", file: "norma/proposals/P-0003.md" }] },
      unreadable_files: ["P-0003.md"],
    },
    "",
    int19Errors,
    "INT-19",
  );
  assert.equal(int19Errors.errors.length, 0);
  assert.equal(containsProposalIdLiteral("texto P-0003.md"), true);
  assert.equal(containsProposalIdLiteral("texto sin ids"), false);
});

test("integrity expected files resolve logical refs from the fixture map", () => {
  const resolved = resolveExpectedIssues(
    [{ code: "propuesta_sin_decision", file: "norma/proposals/{{ref:fac-1}}.md" }],
    { "fac-1": "P-0001" },
    "INT-02",
  );
  assert.deepEqual(resolved, [{ code: "propuesta_sin_decision", file: "norma/proposals/P-0001.md" }]);
  assert.throws(() => resolveExpectedIssues([{ code: "x", file: "{{ref:missing}}" }], {}, "INT-X"));
});
