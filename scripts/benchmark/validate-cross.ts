import { benchmarkDataRelativePath, loadCrossLanguageQueries, loadQueries } from "./data.ts";
import type { CorpusRule } from "./types.ts";
import { addError, containsProposalIdLiteral, type MutableValidation } from "./validation-types.ts";

const CROSS_FILE = benchmarkDataRelativePath("search", "cross_language_queries.json");

function checkCrossEntry(input: {
  readonly entry: ReturnType<typeof loadCrossLanguageQueries>[number];
  readonly queryPairs: ReadonlyMap<string, readonly string[]>;
  readonly corpusById: ReadonlyMap<string, CorpusRule>;
  readonly seen: Set<string>;
  readonly errors: MutableValidation;
}): void {
  const { entry, errors } = input;
  if (input.seen.has(entry.id)) {
    addError(errors, CROSS_FILE, entry.id, "duplicate id");
  }
  input.seen.add(entry.id);
  if (entry.locale !== "es" && entry.locale !== "en-US") {
    addError(errors, CROSS_FILE, entry.id, "invalid locale");
  }
  const expectedTargetLocale = entry.locale === "es" ? "en-US" : "es";
  if (entry.target_locale !== expectedTargetLocale) {
    addError(errors, CROSS_FILE, entry.id, "target_locale must be the opposite language");
  }
  if (!input.queryPairs.get(entry.mirror_pair_id)?.includes(`${entry.locale}:dev`)) {
    addError(errors, CROSS_FILE, entry.id, "cross-language query must derive from a dev mirror pair");
  }
  if (entry.target_ids.length !== 1) {
    addError(errors, CROSS_FILE, entry.id, "target_ids must contain exactly one rule");
  }
  for (const targetId of entry.target_ids) {
    const target = input.corpusById.get(targetId);
    if (target === undefined || target.locale !== entry.target_locale || target.status !== "active") {
      addError(errors, CROSS_FILE, entry.id, `invalid target rule ${targetId}`);
    }
  }
  if (entry.query.trim() === "" || entry.rationale.trim() === "") {
    addError(errors, CROSS_FILE, entry.id, "query and rationale must not be empty");
  }
  if (containsProposalIdLiteral(JSON.stringify(entry))) {
    addError(errors, CROSS_FILE, entry.id, "must not contain literal P-XXXX ids");
  }
}

export function validateCrossLanguage(errors: MutableValidation, corpus: readonly CorpusRule[]): void {
  const cross = loadCrossLanguageQueries();
  if (!Array.isArray(cross)) {
    addError(errors, CROSS_FILE, "", "cross_language_queries.json must be an array");
    return;
  }
  errors.counts["cross_language"] = cross.length;
  if (cross.length !== 10) {
    addError(errors, CROSS_FILE, "", `expected 10 cross-language queries, found ${String(cross.length)}`);
  }
  const queryPairs = new Map<string, string[]>();
  for (const query of loadQueries()) {
    queryPairs.set(query.mirror_pair_id, [
      ...(queryPairs.get(query.mirror_pair_id) ?? []),
      `${query.locale}:${query.split}`,
    ]);
  }
  const corpusById = new Map(corpus.map((rule) => [rule.id, rule]));
  const seen = new Set<string>();
  const locales: Record<string, number> = { es: 0, "en-US": 0 };
  for (const entry of cross) {
    locales[entry.locale] = (locales[entry.locale] ?? 0) + 1;
    checkCrossEntry({ entry, queryPairs, corpusById, seen, errors });
  }
  if (locales["es"] !== 5 || locales["en-US"] !== 5) {
    addError(errors, CROSS_FILE, "", "expected 5 es and 5 en-US cross-language queries");
  }
  for (let number = 1; number <= 5; number += 1) {
    for (const prefix of ["ES", "EN"] as const) {
      const id = `X-${prefix}-${String(number).padStart(3, "0")}`;
      if (!seen.has(id)) {
        addError(errors, CROSS_FILE, "", `missing cross-language query ${id}`);
      }
    }
  }
}
