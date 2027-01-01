import type { QueryEvaluation, SearchVariant } from "./search-types.ts";
import { SEARCH_VARIANTS } from "./search-types.ts";
import type { Locale } from "./types.ts";

const LOCALES: readonly Locale[] = ["es", "en-US"];

function roundedRate(numerator: number, denominator: number): number {
  if (denominator === 0) {
    return 0;
  }
  return Math.round((numerator / denominator) * 10000) / 10000;
}

interface VariantCounts {
  readonly answerable_total: number;
  readonly top1: number;
  readonly top3: number;
  readonly top1_rate: number;
  readonly top3_rate: number;
  readonly no_answer_total: number;
  readonly abstained: number;
  readonly abstention_rate: number;
  readonly purity_violations: number;
}

function countVariant(evaluations: readonly QueryEvaluation[], variant: SearchVariant): VariantCounts {
  const answerable = evaluations.filter((item) => item.type !== "no_answer");
  const noAnswer = evaluations.filter((item) => item.type === "no_answer");
  const top1 = answerable.filter((item) => item.top1[variant]).length;
  const top3 = answerable.filter((item) => item.top3[variant]).length;
  const abstained = noAnswer.filter((item) => item.abstention_correct[variant]).length;
  const purityViolations = answerable.filter((item) => !item.purity[variant]).length;
  return {
    answerable_total: answerable.length,
    top1,
    top3,
    top1_rate: roundedRate(top1, answerable.length),
    top3_rate: roundedRate(top3, answerable.length),
    no_answer_total: noAnswer.length,
    abstained,
    abstention_rate: roundedRate(abstained, noAnswer.length),
    purity_violations: purityViolations,
  };
}

function countsByVariant(evaluations: readonly QueryEvaluation[]): Record<SearchVariant, VariantCounts> {
  const counts = {} as Record<SearchVariant, VariantCounts>;
  for (const variant of SEARCH_VARIANTS) {
    counts[variant] = countVariant(evaluations, variant);
  }
  return counts;
}

function localeAggregate(evaluations: readonly QueryEvaluation[], locale: Locale): Record<string, unknown> {
  const scoped = evaluations.filter((item) => item.locale === locale);
  const byType: Record<string, unknown> = {};
  for (const type of ["literal", "paraphrase", "ambiguous", "no_answer"] as const) {
    const typed = scoped.filter((item) => item.type === type);
    byType[type] = { total: typed.length, by_variant: countsByVariant(typed) };
  }
  return {
    total: scoped.length,
    answerable: scoped.filter((item) => item.type !== "no_answer").length,
    no_answer: scoped.filter((item) => item.type === "no_answer").length,
    by_variant: countsByVariant(scoped),
    by_type: byType,
  };
}

function gateChecks(evaluations: readonly QueryEvaluation[]): readonly string[] {
  const failures: string[] = [];
  for (const locale of LOCALES) {
    const scoped = evaluations.filter((item) => item.locale === locale);
    const counts = countsByVariant(scoped);
    for (const variant of SEARCH_VARIANTS) {
      const variantCounts = counts[variant];
      if (variantCounts.answerable_total === 0) {
        failures.push(`answerable_missing:${locale}:${variant}`);
        continue;
      }
      if (variantCounts.top3 * 5 < variantCounts.answerable_total * 4) {
        failures.push(`top3_below_80:${locale}:${variant}:${variantCounts.top3}/${variantCounts.answerable_total}`);
      }
      if (variantCounts.no_answer_total > 0 && variantCounts.abstained !== variantCounts.no_answer_total) {
        failures.push(
          `abstention_incomplete:${locale}:${variant}:${variantCounts.abstained}/${variantCounts.no_answer_total}`,
        );
      }
      if (variantCounts.purity_violations > 0) {
        failures.push(`language_purity:${locale}:${variant}:${variantCounts.purity_violations}`);
      }
    }
  }
  return failures;
}

export function summarizeSearch(input: {
  readonly evaluations: readonly QueryEvaluation[];
  readonly failures: readonly string[];
}): {
  readonly aggregates: Readonly<Record<string, unknown>>;
  readonly gate: { readonly pass: boolean; readonly failures: readonly string[] };
  readonly counts: Readonly<Record<string, number>>;
} {
  const aggregates: Record<string, unknown> = {
    by_locale: Object.fromEntries(LOCALES.map((locale) => [locale, localeAggregate(input.evaluations, locale)])),
    by_variant: countsByVariant(input.evaluations),
  };
  const failures = [...input.failures, ...gateChecks(input.evaluations)];
  return {
    aggregates,
    gate: { pass: failures.length === 0, failures },
    counts: {
      queries: input.evaluations.length,
      answerable: input.evaluations.filter((item) => item.type !== "no_answer").length,
      no_answer: input.evaluations.filter((item) => item.type === "no_answer").length,
      failures: failures.length,
    },
  };
}
