import { benchmarkDataRelativePath, loadLatencyRules } from "./data.ts";
import type { LatencyRule } from "./types.ts";
import { addError, isStringArray, type MutableValidation } from "./validation-types.ts";

const LATENCY_FILE = benchmarkDataRelativePath("search", "latency_rules.json");

function validateLatencyRule(rule: LatencyRule, index: number, errors: MutableValidation): void {
  const base = `[${String(index)}]`;
  if (!/^REG-LAT-\d{3}$/u.test(rule.id)) {
    addError(errors, LATENCY_FILE, base, `invalid latency rule id ${String(rule.id)}`);
  }
  if (rule.status !== "active" || rule.version !== 1) {
    addError(errors, LATENCY_FILE, base, "latency rule must be active version 1");
  }
  if (rule.locale !== "es" && rule.locale !== "en-US") {
    addError(errors, LATENCY_FILE, base, "invalid locale");
  }
  if (rule.updated_at !== "2027-01-01" || rule.approved_by !== "Fixture Bot") {
    addError(errors, LATENCY_FILE, base, "updated_at/approved_by mismatch");
  }
  if (!isStringArray(rule.tags) || rule.tags.length === 0 || !isStringArray(rule.scope) || rule.scope.length === 0) {
    addError(errors, LATENCY_FILE, base, "tags and scope must be non-empty arrays");
  }
  if (rule.title.trim() === "" || rule.owner.trim() === "" || rule.body.trim() === "") {
    addError(errors, LATENCY_FILE, base, "title, owner and body are required");
  }
  if (typeof rule.source !== "string" || rule.source.trim() === "") {
    addError(errors, LATENCY_FILE, base, "source is required");
  }
}

export function validateLatencyRules(errors: MutableValidation): readonly LatencyRule[] {
  const rules = loadLatencyRules();
  errors.counts["latency_rules"] = rules.length;
  if (rules.length !== 70) {
    addError(errors, LATENCY_FILE, "", `expected 70 latency rules, found ${String(rules.length)}`);
  }
  const ids = new Set<string>();
  for (const [index, rule] of rules.entries()) {
    if (ids.has(rule.id)) {
      addError(errors, LATENCY_FILE, `[${String(index)}]`, `duplicate id ${rule.id}`);
    }
    ids.add(rule.id);
    validateLatencyRule(rule, index, errors);
  }
  for (let number = 1; number <= 70; number += 1) {
    const id = `REG-LAT-${String(number).padStart(3, "0")}`;
    if (!ids.has(id)) {
      addError(errors, LATENCY_FILE, "", `missing latency rule ${id}`);
    }
  }
  return rules;
}
