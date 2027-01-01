import assert from "node:assert/strict";
import test from "node:test";

import {
  PROPOSAL_LANGUAGE_DICTIONARIES,
  PROPOSAL_LANGUAGE_WARNING_CODES,
  detectProposalLanguageWarnings,
  type ProposalLanguageInput,
  type ProposalLanguageWarning,
  type ProposalLanguageWarningCode,
} from "#core/proposal-language.ts";

interface SignalCase {
  readonly name: string;
  readonly code: ProposalLanguageWarningCode;
  readonly input: ProposalLanguageInput;
  readonly field: "title" | "body" | "rationale";
  readonly expectedTerm: string;
}

const SIGNAL_CASES: readonly SignalCase[] = [
  {
    name: "ES code block",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.codeBlock,
    input: {
      body: "Aplicar el descuento cuando se cumpla:\n```sql\nSELECT id FROM descuentos WHERE activo = 1\n```\nAl resto, no.",
    },
    field: "body",
    expectedTerm: "SELECT id FROM descuentos",
  },
  {
    name: "EN code block",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.codeBlock,
    input: { body: "Apply the discount when this holds:\n```js\nconst active = true;\n```\nOtherwise, skip it." },
    field: "body",
    expectedTerm: "const active = true;",
  },
  {
    name: "ES URL",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.url,
    input: { body: "El detalle está en https://ejemplo.com/politica/descuentos para consulta." },
    field: "body",
    expectedTerm: "https://ejemplo.com/politica/descuentos",
  },
  {
    name: "EN URL",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.url,
    input: { body: "See https://example.com/policy/discounts." },
    field: "body",
    expectedTerm: "https://example.com/policy/discounts",
  },
  {
    name: "ES HTTP method with path",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.httpRoute,
    input: { body: "Enviar la solicitud mediante POST /api/descuentos al sistema." },
    field: "body",
    expectedTerm: "POST /api/descuentos",
  },
  {
    name: "EN HTTP method with path",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.httpRoute,
    input: { body: "Submit the request with DELETE /api/discounts/{id}." },
    field: "body",
    expectedTerm: "DELETE /api/discounts/{id}",
  },
  {
    name: "ES file path and extension",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.filePath,
    input: { body: "El texto se guarda en src/domain/discount.ts y se documenta en README.md." },
    field: "body",
    expectedTerm: "src/domain/discount.ts",
  },
  {
    name: "ES bare file name",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.filePath,
    input: { body: "Editar config.json antes de aplicar el descuento." },
    field: "body",
    expectedTerm: "config.json",
  },
  {
    name: "EN file path and extension",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.filePath,
    input: { body: "Update src/core/discount.ts and document it in docs/rules.md." },
    field: "body",
    expectedTerm: "src/core/discount.ts",
  },
  {
    name: "ES camelCase identifier",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.identifier,
    input: { body: "Modificar el campo discountLimit de la regla." },
    field: "body",
    expectedTerm: "discountLimit",
  },
  {
    name: "ES PascalCase identifier",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.identifier,
    input: { body: "DiscountPolicy decide el límite aplicable." },
    field: "body",
    expectedTerm: "DiscountPolicy",
  },
  {
    name: "ES snake_case identifier",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.identifier,
    input: { body: "Guardar en discount_limit el valor acordado." },
    field: "body",
    expectedTerm: "discount_limit",
  },
  {
    name: "EN camelCase, PascalCase and snake_case identifiers",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.identifier,
    input: { body: "The userAccount value, OrderService and order_total use the same rule." },
    field: "body",
    expectedTerm: "userAccount",
  },
  {
    name: "ES technical term",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.technicalTerm,
    input: { body: "La norma exige revisar el endpoint antes de cerrar." },
    field: "body",
    expectedTerm: "endpoint",
  },
  {
    name: "EN technical term",
    code: PROPOSAL_LANGUAGE_WARNING_CODES.technicalTerm,
    input: { body: "The rule requires reviewing the endpoint before closing." },
    field: "body",
    expectedTerm: "endpoint",
  },
];

function hasWarning(
  warnings: readonly ProposalLanguageWarning[],
  code: ProposalLanguageWarningCode,
  field: string,
  expectedTerm: string,
): boolean {
  return warnings.some(
    (warning) =>
      warning.code === code &&
      warning.field === field &&
      warning.term.toLowerCase().includes(expectedTerm.toLowerCase()),
  );
}

test("high-confidence signals are detected in Spanish and English with their field and term", () => {
  for (const signal of SIGNAL_CASES) {
    const warnings = detectProposalLanguageWarnings(signal.input);
    assert.equal(
      hasWarning(warnings, signal.code, signal.field, signal.expectedTerm),
      true,
      `${signal.name}: ${JSON.stringify(warnings)}`,
    );
  }
});

test("all English identifier styles are reported separately", () => {
  const warnings = detectProposalLanguageWarnings({
    body: "The userAccount value, OrderService and order_total use the same rule.",
  });
  assert.deepEqual(
    warnings.map((warning) => warning.term),
    ["userAccount", "OrderService", "order_total"],
  );
  assert.equal(
    warnings.every((warning) => warning.code === PROPOSAL_LANGUAGE_WARNING_CODES.identifier),
    true,
  );
});

test("clear implementation terms are detected in Spanish", () => {
  const terms = [
    "endpoint",
    "SQL",
    "backend",
    "frontend",
    "deploy",
    "commit",
    "framework",
    "migración",
    "payload",
    "webhook",
    "middleware",
    "timeout",
  ];
  for (const term of terms) {
    const warnings = detectProposalLanguageWarnings({ body: `La norma usa ${term} en este caso.` });
    assert.equal(
      hasWarning(warnings, PROPOSAL_LANGUAGE_WARNING_CODES.technicalTerm, "body", term),
      true,
      `ES technical term not detected: ${term}`,
    );
  }
});

test("clear implementation terms are detected in English", () => {
  const terms = [
    "endpoint",
    "SQL",
    "backend",
    "frontend",
    "deploy",
    "commit",
    "framework",
    "migration",
    "database",
    "payload",
    "webhook",
    "regex",
    "middleware",
    "timeout",
    "schema",
    "flag",
  ];
  for (const term of terms) {
    const warnings = detectProposalLanguageWarnings({ body: `The rule uses ${term} in this case.` });
    assert.equal(
      hasWarning(warnings, PROPOSAL_LANGUAGE_WARNING_CODES.technicalTerm, "body", term),
      true,
      `EN technical term not detected: ${term}`,
    );
  }
});

test("every dictionary entry matches itself as a technical term", () => {
  for (const [locale, terms] of Object.entries(PROPOSAL_LANGUAGE_DICTIONARIES)) {
    for (const term of terms) {
      const warnings = detectProposalLanguageWarnings({ body: `La norma usa ${term} en este caso.` });
      assert.equal(
        hasWarning(warnings, PROPOSAL_LANGUAGE_WARNING_CODES.technicalTerm, "body", term),
        true,
        `${locale}:${term}`,
      );
    }
  }
});
