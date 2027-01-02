import { benchmarkDataRelativePath, loadGoldenSet } from "./data.ts";
import type { GoldenSample, GoldenSet } from "./task-types.ts";
import { addError, normalizeForCheck, type MutableValidation } from "./validation-types.ts";

const GOLDEN_FILE = benchmarkDataRelativePath("proposals", "golden_set.json");
const AMBIGUOUS_TERMS = {
  es: [
    "cliente",
    "cuenta",
    "factura",
    "pedido",
    "pago",
    "usuario",
    "token",
    "clase",
    "tabla",
    "función",
    "columna",
    "componente",
  ],
  "en-US": [
    "customer",
    "account",
    "invoice",
    "order",
    "payment",
    "user",
    "token",
    "class",
    "table",
    "function",
    "column",
    "component",
  ],
};
const POSITIVE_CODES = ["code_block", "url", "http_route", "file_path", "identifier", "technical_term"];

function checkGoldenSample(input: {
  readonly sample: GoldenSample;
  readonly golden: GoldenSet;
  readonly errors: MutableValidation;
  readonly seenRuleIds: Set<string>;
}): void {
  const { sample, errors, golden } = input;
  const base = sample.id;
  if (sample.title.trim() === "" || sample.body.trim() === "" || sample.rationale.trim() === "") {
    addError(errors, GOLDEN_FILE, base, "title, body and rationale are required");
  }
  if (!/^REG-GLD-(ES|EN)-\d{3}$/u.test(sample.rule_id)) {
    addError(errors, GOLDEN_FILE, base, "invalid golden rule_id");
  }
  if (input.seenRuleIds.has(sample.rule_id)) {
    addError(errors, GOLDEN_FILE, base, "duplicate golden rule_id");
  }
  input.seenRuleIds.add(sample.rule_id);
  if (sample.locale === "es" && !sample.rule_id.startsWith("REG-GLD-ES-")) {
    addError(errors, GOLDEN_FILE, base, "es sample must use REG-GLD-ES- rule id");
  }
  if (sample.locale === "en-US" && !sample.rule_id.startsWith("REG-GLD-EN-")) {
    addError(errors, GOLDEN_FILE, base, "en-US sample must use REG-GLD-EN- rule id");
  }
  if (sample.kind === "negative") {
    const terms = golden.ambiguous_terms[sample.locale] ?? [];
    if (sample.ambiguous_term === undefined || !terms.includes(sample.ambiguous_term)) {
      addError(errors, GOLDEN_FILE, base, "negative sample must declare a covered ambiguous_term");
    } else {
      const corpus = normalizeForCheck([sample.title, sample.body, sample.rationale].join(" "));
      if (!corpus.includes(normalizeForCheck(sample.ambiguous_term))) {
        addError(errors, GOLDEN_FILE, base, "negative sample text must contain its ambiguous term");
      }
    }
    if (sample.expected_codes.length > 0) {
      addError(errors, GOLDEN_FILE, base, "negative sample must have empty expected_codes");
    }
  } else if (sample.kind === "positive") {
    if (sample.warning_code === undefined || !golden.positive_codes.includes(sample.warning_code)) {
      addError(errors, GOLDEN_FILE, base, "positive sample must declare a covered warning_code");
    } else if (JSON.stringify(sample.expected_codes) !== JSON.stringify([sample.warning_code])) {
      addError(errors, GOLDEN_FILE, base, "positive sample expected_codes must equal [warning_code]");
    }
  } else {
    addError(errors, GOLDEN_FILE, base, "sample kind must be negative or positive");
  }
}

function checkGoldenCoverage(golden: GoldenSet, errors: MutableValidation): void {
  for (const locale of ["es", "en-US"] as const) {
    const scoped = golden.samples.filter((sample) => sample.locale === locale);
    const negatives = scoped.filter((sample) => sample.kind === "negative");
    const positives = scoped.filter((sample) => sample.kind === "positive");
    const terms = new Set(negatives.map((sample) => sample.ambiguous_term ?? ""));
    const codes = new Set(positives.map((sample) => sample.warning_code ?? ""));
    if (negatives.length !== 12 || terms.size !== 12 || [...AMBIGUOUS_TERMS[locale]].some((term) => !terms.has(term))) {
      addError(errors, GOLDEN_FILE, locale, "expected 12 negative samples covering the 12 ambiguous terms");
    }
    if (positives.length !== 6 || codes.size !== 6 || POSITIVE_CODES.some((code) => !codes.has(code))) {
      addError(errors, GOLDEN_FILE, locale, "expected 6 positive samples covering the 6 warning codes");
    }
  }
}

export function validateGoldenSet(errors: MutableValidation): void {
  const golden = loadGoldenSet();
  errors.counts["golden_samples"] = Array.isArray(golden.samples) ? golden.samples.length : 0;
  if (golden.schema_version !== 1 || !Array.isArray(golden.samples)) {
    addError(errors, GOLDEN_FILE, "", "schema_version must be 1 and samples must be an array");
    return;
  }
  if (golden.samples.length !== 36) {
    addError(errors, GOLDEN_FILE, "", `expected 36 golden samples, found ${String(golden.samples.length)}`);
  }
  if (
    JSON.stringify(golden.ambiguous_terms.es) !== JSON.stringify(AMBIGUOUS_TERMS.es) ||
    JSON.stringify(golden.ambiguous_terms["en-US"]) !== JSON.stringify(AMBIGUOUS_TERMS["en-US"])
  ) {
    addError(errors, GOLDEN_FILE, "ambiguous_terms", "ambiguous term lists must match the frozen 12 terms per locale");
  }
  if (JSON.stringify(golden.positive_codes) !== JSON.stringify(POSITIVE_CODES)) {
    addError(errors, GOLDEN_FILE, "positive_codes", "positive codes must match the frozen six codes");
  }
  const seenRuleIds = new Set<string>();
  for (const sample of golden.samples) {
    checkGoldenSample({ sample, golden, errors, seenRuleIds });
  }
  checkGoldenCoverage(golden, errors);
}
