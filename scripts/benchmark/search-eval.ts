import { sameIdSequence } from "./context-markdown.ts";
import type { PassObservation, QueryEvaluation, SearchVariant, VariantObservation } from "./search-types.ts";
import { SEARCH_VARIANTS } from "./search-types.ts";
import type { SearchQuery } from "./types.ts";

function recordsEqual(left: readonly number[] | null, right: readonly number[] | null): boolean {
  if (left === null || right === null) {
    return left === right;
  }
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function variantStabilityAndParse(input: {
  readonly queryId: string;
  readonly variant: SearchVariant;
  readonly passes: readonly PassObservation[];
}): readonly string[] {
  const failures: string[] = [];
  const first = input.passes[0]?.variants[input.variant];
  if (first === undefined) {
    return [`missing_pass:${input.queryId}:${input.variant}`];
  }
  for (const pass of input.passes) {
    const current = pass.variants[input.variant];
    if (current.parse_state === "parse_error") {
      failures.push(`parse_error:${input.queryId}:${input.variant}:${current.error ?? "unknown"}`);
    }
    if (
      !sameIdSequence(first.ids, current.ids) ||
      first.abstention !== current.abstention ||
      first.parse_state !== current.parse_state ||
      !recordsEqual(first.scores, current.scores)
    ) {
      failures.push(`stability_mismatch:${input.queryId}:${input.variant}:pass_${String(pass.pass)}`);
    }
  }
  return failures;
}

function variantInterfaceChecks(deterministic: Readonly<Record<SearchVariant, VariantObservation>>): {
  readonly consistencyErrors: readonly string[];
  readonly scoreErrors: readonly string[];
} {
  const consistencyErrors: string[] = [];
  const scoreErrors: string[] = [];
  const base = deterministic.cli_search;
  for (const variant of SEARCH_VARIANTS) {
    const observation = deterministic[variant];
    if (observation.parse_state === "parse_error" || !sameIdSequence(base.ids, observation.ids)) {
      consistencyErrors.push(`ids_order_mismatch:${variant}`);
    }
  }
  const scoredVariants: readonly SearchVariant[] = ["cli_search", "cli_context", "mcp_search_rules"];
  for (const variant of scoredVariants) {
    if (!recordsEqual(deterministic.cli_search.scores, deterministic[variant].scores)) {
      scoreErrors.push(`scores_mismatch:${variant}`);
    }
  }
  return { consistencyErrors, scoreErrors };
}

interface VariantOutcome {
  readonly top1: Record<SearchVariant, boolean>;
  readonly top3: Record<SearchVariant, boolean>;
  readonly purity: Record<SearchVariant, boolean>;
  readonly abstention_correct: Record<SearchVariant, boolean>;
  readonly failures: readonly string[];
}

function evaluateVariantOutcome(input: {
  readonly query: SearchQuery;
  readonly observations: Readonly<Record<SearchVariant, VariantObservation>>;
  readonly otherLocaleIds: ReadonlySet<string>;
}): VariantOutcome {
  const top1 = {} as Record<SearchVariant, boolean>;
  const top3 = {} as Record<SearchVariant, boolean>;
  const purity = {} as Record<SearchVariant, boolean>;
  const abstentionCorrect = {} as Record<SearchVariant, boolean>;
  const failures: string[] = [];
  const answerable = input.query.type !== "no_answer";
  for (const variant of SEARCH_VARIANTS) {
    const observation = input.observations[variant];
    const top3Ids = observation.ids.slice(0, 3);
    if (answerable) {
      top1[variant] = input.query.expected_ids.includes(observation.ids[0] ?? "");
      top3[variant] = input.query.expected_ids.some((id) => top3Ids.includes(id));
      purity[variant] = top3Ids.every((id) => !input.otherLocaleIds.has(id));
      abstentionCorrect[variant] = false;
      if (!purity[variant]) {
        failures.push(`language_purity:${input.query.id}:${variant}`);
      }
    } else {
      top1[variant] = false;
      top3[variant] = false;
      purity[variant] = true;
      abstentionCorrect[variant] = observation.parse_state !== "parse_error" && observation.abstention;
      if (!abstentionCorrect[variant]) {
        failures.push(`abstention:${input.query.id}:${variant}`);
      }
    }
  }
  return { top1, top3, purity, abstention_correct: abstentionCorrect, failures };
}

function buildEvaluation(input: {
  readonly query: SearchQuery;
  readonly deterministic: Readonly<Record<SearchVariant, VariantObservation>>;
  readonly interfaceChecks: ReturnType<typeof variantInterfaceChecks>;
  readonly outcome: VariantOutcome;
  readonly stabilityErrors: readonly string[];
  readonly passesCount: number;
}): QueryEvaluation {
  return {
    query_id: input.query.id,
    mirror_pair_id: input.query.mirror_pair_id,
    locale: input.query.locale,
    type: input.query.type,
    split: input.query.split,
    query: input.query.query,
    expected_ids: input.query.expected_ids,
    variants: input.deterministic,
    top1: input.outcome.top1,
    top3: input.outcome.top3,
    purity: input.outcome.purity,
    abstention_correct: input.outcome.abstention_correct,
    interface_consistency_ok: input.interfaceChecks.consistencyErrors.length === 0,
    interface_consistency_errors: input.interfaceChecks.consistencyErrors,
    score_consistency_ok: input.interfaceChecks.scoreErrors.length === 0,
    score_consistency_errors: input.interfaceChecks.scoreErrors,
    stability_ok: input.stabilityErrors.length === 0,
    stability_errors: input.stabilityErrors,
    passes_count: input.passesCount,
  };
}

export function evaluateQuery(input: {
  readonly query: SearchQuery;
  readonly passes: readonly PassObservation[];
  readonly otherLocaleIds: ReadonlySet<string>;
}): { readonly evaluation: QueryEvaluation; readonly failures: readonly string[] } {
  const stabilityFailures = SEARCH_VARIANTS.flatMap((variant) =>
    variantStabilityAndParse({ queryId: input.query.id, variant, passes: input.passes }),
  );
  const deterministic = input.passes[0]?.variants;
  if (deterministic === undefined) {
    throw new Error(`No observations for query ${input.query.id}`);
  }
  const interfaceChecks = variantInterfaceChecks(deterministic);
  const outcome = evaluateVariantOutcome({
    query: input.query,
    observations: deterministic,
    otherLocaleIds: input.otherLocaleIds,
  });
  const failures = [
    ...stabilityFailures,
    ...interfaceChecks.consistencyErrors.map((item) => `${item}:${input.query.id}`),
    ...interfaceChecks.scoreErrors.map((item) => `${item}:${input.query.id}`),
    ...outcome.failures,
  ];
  const stabilityErrors = failures.filter(
    (item) => item.startsWith("stability_mismatch:") || item.startsWith("parse_error:"),
  );
  const evaluation = buildEvaluation({
    query: input.query,
    deterministic,
    interfaceChecks,
    outcome,
    stabilityErrors,
    passesCount: input.passes.length,
  });
  return { evaluation, failures };
}
