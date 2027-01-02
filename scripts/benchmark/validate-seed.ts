import { benchmarkDataRelativePath, loadSeedOrder } from "./data.ts";
import type { CorpusRule } from "./types.ts";
import { addError, type MutableValidation } from "./validation-types.ts";

const SEED_FILE = benchmarkDataRelativePath("corpus", "seed-order.json");
const EXPECTED_PAIR_IDS: readonly (readonly [string, string])[] = [
  ["REG-FAC-001", "REG-BIL-001"],
  ["REG-FAC-002", "REG-BIL-002"],
  ["REG-DES-001", "REG-DIS-001"],
  ["REG-DES-002", "REG-DIS-002"],
  ["REG-IMP-001", "REG-TAX-001"],
  ["REG-IMP-002", "REG-TAX-002"],
  ["REG-ENV-001", "REG-SHI-001"],
  ["REG-ENV-002", "REG-SHI-002"],
  ["REG-DEV-001", "REG-RET-001"],
  ["REG-DEV-002", "REG-RET-002"],
  ["REG-RRH-001", "REG-HRM-001"],
  ["REG-RRH-002", "REG-HRM-002"],
  ["REG-ACC-001", "REG-ACS-001"],
  ["REG-ACC-002", "REG-ACS-002"],
  ["REG-PRI-001", "REG-PRV-001"],
];

function validatePairList(rules: readonly CorpusRule[], errors: MutableValidation): void {
  const seed = loadSeedOrder();
  if (seed.schema_version !== 1 || seed.fixture !== "corpus-full") {
    addError(errors, SEED_FILE, "", "schema_version must be 1 and fixture corpus-full");
  }
  if (seed.mirror_pairs.length !== 15) {
    addError(errors, SEED_FILE, "mirror_pairs", "must contain 15 pairs");
  }
  for (const [index, [esId, enId]] of EXPECTED_PAIR_IDS.entries()) {
    const pair = seed.mirror_pairs[index];
    if (pair === undefined || pair.es !== esId || pair["en-US"] !== enId) {
      addError(errors, SEED_FILE, `mirror_pairs[${String(index)}]`, `expected ${esId}/${enId}`);
    }
  }
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  for (const pair of seed.mirror_pairs) {
    const es = byId.get(pair.es);
    const en = byId.get(pair["en-US"]);
    if (es?.locale !== "es" || en?.locale !== "en-US") {
      addError(errors, SEED_FILE, pair.pair_id, "mirror pair must reference one es and one en-US rule");
    }
  }
}

function validateOrder(rules: readonly CorpusRule[], errors: MutableValidation): void {
  const seed = loadSeedOrder();
  if (seed.order.length !== 30 || new Set(seed.order).size !== 30) {
    addError(errors, SEED_FILE, "order", "must list 30 unique corpus rule ids");
  }
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const positions = new Map(seed.order.map((id, index) => [id, index]));
  for (const id of seed.order) {
    if (!byId.has(id)) {
      addError(errors, SEED_FILE, "order", `unknown rule id ${id}`);
    }
  }
  for (const rule of rules) {
    const sourcePosition = positions.get(rule.id);
    if (sourcePosition === undefined) {
      addError(errors, SEED_FILE, "order", `missing rule ${rule.id}`);
      continue;
    }
    for (const relation of rule.relations) {
      const targetPosition = positions.get(relation.target);
      if (targetPosition !== undefined && targetPosition >= sourcePosition) {
        addError(errors, SEED_FILE, rule.id, `target ${relation.target} must be created before source`);
      }
    }
  }
}

export function validateSeedOrder(rules: readonly CorpusRule[], errors: MutableValidation): void {
  validatePairList(rules, errors);
  validateOrder(rules, errors);
}
