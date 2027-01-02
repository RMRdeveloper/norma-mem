import { benchmarkDataRelativePath } from "./data.ts";
import type { SearchQuery } from "./types.ts";
import { addError, type MutableValidation } from "./validation-types.ts";

const QUERIES_FILE = benchmarkDataRelativePath("search", "queries.json");
const QUERY_TYPES = ["literal", "paraphrase", "ambiguous", "no_answer"] as const;

export function validateQueryMirrorPairs(queries: readonly SearchQuery[], errors: MutableValidation): void {
  const byPair = new Map<string, SearchQuery[]>();
  for (const query of queries) {
    if (!/^MP-\d{3}$/u.test(query.mirror_pair_id)) {
      addError(errors, QUERIES_FILE, query.id, `invalid mirror_pair_id ${query.mirror_pair_id}`);
    }
    byPair.set(query.mirror_pair_id, [...(byPair.get(query.mirror_pair_id) ?? []), query]);
  }
  if (byPair.size !== 40) {
    addError(errors, QUERIES_FILE, "mirror_pair_id", `expected 40 mirror pairs, found ${String(byPair.size)}`);
  }
  const pairIdsByType = new Map<string, string[]>();
  for (const [pairId, entries] of byPair) {
    const es = entries.find((entry) => entry.locale === "es");
    const en = entries.find((entry) => entry.locale === "en-US");
    if (entries.length !== 2 || es === undefined || en === undefined) {
      addError(errors, QUERIES_FILE, pairId, "mirror pair must contain one es and one en-US query");
      continue;
    }
    if (es.type !== en.type || es.split !== en.split) {
      addError(errors, QUERIES_FILE, pairId, "mirror pair members must share type and split");
    }
    pairIdsByType.set(es.type, [...(pairIdsByType.get(es.type) ?? []), pairId]);
  }
  for (const type of QUERY_TYPES) {
    const ids = (pairIdsByType.get(type) ?? []).toSorted();
    for (const [index, pairId] of ids.entries()) {
      const expectedSplit = index % 2 === 0 ? "dev" : "holdout";
      if ((byPair.get(pairId) ?? []).some((entry) => entry.split !== expectedSplit)) {
        addError(errors, QUERIES_FILE, pairId, `mirror pair ${type} must be ${expectedSplit} by alternation`);
      }
    }
  }
}
