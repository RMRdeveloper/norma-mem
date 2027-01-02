import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parse as parseYaml } from "yaml";

import {
  BENCHMARK_VERSION,
  benchmarkDataRelativePath,
  loadCorpusRules,
  loadLatencyRules,
  loadLexicalSpec,
  versionedPath,
} from "./data.ts";
import { buildStopwordSet, specConstants, tokenize } from "./lint-lexical.ts";
import type { CorpusRule, LatencyRule } from "./types.ts";
import { addError, countWords, normalizeForCheck, type MutableValidation } from "./validation-types.ts";

const CORPUS_FILE = benchmarkDataRelativePath("corpus", "rules");
const CORPUS_README = benchmarkDataRelativePath("corpus", "README.md");
const ALLOWED_FRONTMATTER_KEYS = new Set([
  "id",
  "title",
  "status",
  "version",
  "owner",
  "tags",
  "scope",
  "relations",
  "updated_at",
  "approved_by",
  "source",
]);
const RELATION_TYPES = new Set(["depends_on", "exception_to", "supersedes", "refines", "part_of", "related_to"]);
const REQUIRED_RELATIONS: readonly (readonly [string, string, string])[] = [
  ["REG-DES-002", "exception_to", "REG-DES-001"],
  ["REG-DIS-002", "exception_to", "REG-DIS-001"],
  ["REG-IMP-002", "depends_on", "REG-IMP-001"],
  ["REG-TAX-002", "depends_on", "REG-TAX-001"],
  ["REG-ENV-002", "depends_on", "REG-ENV-001"],
  ["REG-SHI-002", "depends_on", "REG-SHI-001"],
  ["REG-DEV-002", "exception_to", "REG-DEV-001"],
  ["REG-RET-002", "exception_to", "REG-RET-001"],
  ["REG-RRH-002", "related_to", "REG-RRH-001"],
  ["REG-HRM-002", "related_to", "REG-HRM-001"],
  ["REG-ACC-002", "refines", "REG-ACC-001"],
  ["REG-ACS-002", "refines", "REG-ACS-001"],
  ["REG-PRI-001", "part_of", "REG-ACC-001"],
  ["REG-PRV-001", "part_of", "REG-ACS-001"],
  ["REG-DES-001", "depends_on", "REG-FAC-001"],
  ["REG-DIS-001", "depends_on", "REG-BIL-001"],
];
const FORBIDDEN_ROOTS = [
  "mudanz",
  "mudanza",
  "moving",
  "relocation",
  "viaj",
  "viatic",
  "travel",
  "comision de servicio",
];

function ruleFile(id: string): string {
  return `${CORPUS_FILE}/${id}.md`;
}

function checkFrontmatterKeys(rule: CorpusRule, errors: MutableValidation): void {
  const text = readFileSync(rule.path, "utf8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/u.exec(text);
  if (match === null) {
    return;
  }
  const parsed = parseYaml(match[1] ?? "") as unknown;
  if (typeof parsed !== "object" || parsed === null) {
    return;
  }
  for (const key of Object.keys(parsed as Record<string, unknown>)) {
    if (!ALLOWED_FRONTMATTER_KEYS.has(key)) {
      addError(errors, ruleFile(rule.id), "frontmatter", `unknown field ${key}`);
    }
  }
}

function validateRuleFields(rule: CorpusRule, errors: MutableValidation): void {
  const file = ruleFile(rule.id);
  if (!/^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u.test(rule.id)) {
    addError(errors, file, "id", "invalid rule id format");
  }
  if (rule.status !== "active" || rule.version !== 1) {
    addError(errors, file, "status/version", "must be active version 1");
  }
  if (rule.updated_at !== "2027-01-01" || rule.approved_by !== "Fixture Bot") {
    addError(errors, file, "updated_at/approved_by", "must be 2027-01-01 / Fixture Bot");
  }
  if (rule.title.trim() === "" || rule.owner.trim() === "") {
    addError(errors, file, "title/owner", "must not be empty");
  }
  for (const [name, labels] of [
    ["tags", rule.tags],
    ["scope", rule.scope],
  ] as const) {
    if (labels.length === 0 || labels.length > 30) {
      addError(errors, file, name, "must contain between 1 and 30 labels");
    }
    if (labels.some((label) => label.length > 40 || label.trim() === "")) {
      addError(errors, file, name, "labels must be non-empty and at most 40 characters");
    }
  }
  const paragraphs = rule.body.split(/\r?\n\s*\r?\n/u).filter((item) => item.trim() !== "");
  if (paragraphs.length === 0 || paragraphs.length > 6) {
    addError(errors, file, "body", "must have between 1 and 6 paragraphs");
  }
  const words = countWords(rule.body);
  if (words < 35 || words > 480) {
    addError(errors, file, "body", `word count ${String(words)} outside expected range 35..480`);
  }
  if (rule.body.split(/\r?\n/u).some((line) => /^#{1,6}\s/u.test(line))) {
    addError(errors, file, "body", "must not contain Markdown headings");
  }
  checkFrontmatterKeys(rule, errors);
}

function checkRuleRelation(input: {
  readonly rule: CorpusRule;
  readonly relation: { readonly type: string; readonly target: string };
  readonly seen: Set<string>;
  readonly byId: ReadonlyMap<string, CorpusRule>;
  readonly errors: MutableValidation;
}): void {
  const { rule, relation, seen, byId, errors } = input;
  const key = `${relation.type}:${relation.target}`;
  if (seen.has(key)) {
    addError(errors, ruleFile(rule.id), "relations", `duplicate relation ${key}`);
  }
  seen.add(key);
  if (!RELATION_TYPES.has(relation.type)) {
    addError(errors, ruleFile(rule.id), "relations", `unsupported relation type ${relation.type}`);
  }
  if (relation.type === "supersedes") {
    addError(
      errors,
      ruleFile(rule.id),
      "relations",
      `supersedes requires a deprecated target and is not used in ${BENCHMARK_VERSION}`,
    );
  }
  if (relation.target === rule.id) {
    addError(errors, ruleFile(rule.id), "relations", "self-referencing relation");
  }
  const target = byId.get(relation.target);
  if (target === undefined) {
    addError(errors, ruleFile(rule.id), "relations", `unknown target ${relation.target}`);
  } else if (target.locale !== rule.locale) {
    addError(errors, ruleFile(rule.id), "relations", `cross-language target ${relation.target}`);
  }
}

function checkCycles(rules: readonly CorpusRule[], errors: MutableValidation): void {
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const hasCycle = (id: string): boolean => {
    if (visiting.has(id)) {
      return true;
    }
    if (visited.has(id)) {
      return false;
    }
    visiting.add(id);
    const rule = byId.get(id);
    for (const relation of rule?.relations ?? []) {
      if (hasCycle(relation.target)) {
        return true;
      }
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  for (const rule of rules) {
    if (hasCycle(rule.id)) {
      addError(errors, ruleFile(rule.id), "relations", "relation cycle detected");
    }
  }
}

function validateRelations(rules: readonly CorpusRule[], errors: MutableValidation): void {
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const relationKeys = new Map<string, Set<string>>();
  for (const rule of rules) {
    const seen = new Set<string>();
    for (const relation of rule.relations) {
      checkRuleRelation({ rule, relation, seen, byId, errors });
    }
    relationKeys.set(rule.id, seen);
  }
  for (const [source, type, target] of REQUIRED_RELATIONS) {
    if (!relationKeys.get(source)?.has(`${type}:${target}`)) {
      addError(errors, ruleFile(source), "relations", `missing required relation ${type}:${target}`);
    }
  }
  checkCycles(rules, errors);
}

export function validateCorpusRules(errors: MutableValidation): readonly CorpusRule[] {
  const dir = versionedPath("corpus", "rules");
  const rules = loadCorpusRules();
  errors.counts["corpus_rules"] = rules.length;
  if (rules.length !== 30) {
    addError(errors, CORPUS_FILE, "", `expected 30 rule files, found ${String(rules.length)}`);
  }
  const ids = new Set<string>();
  for (const rule of rules) {
    if (ids.has(rule.id)) {
      addError(errors, ruleFile(rule.id), "id", "duplicate rule id");
    }
    ids.add(rule.id);
    if (!existsSync(join(dir, `${rule.id}.md`))) {
      addError(errors, ruleFile(rule.id), "", "filename must match rule id");
    }
    validateRuleFields(rule, errors);
  }
  if (!existsSync(versionedPath("corpus", "README.md"))) {
    addError(errors, CORPUS_README, "", "corpus README is missing");
  }
  validateRelations(rules, errors);
  return rules;
}

function labelTokenSets(rules: readonly (CorpusRule | LatencyRule)[]): {
  readonly es: ReadonlyMap<string, readonly string[]>;
  readonly en: ReadonlyMap<string, readonly string[]>;
} {
  const spec = loadLexicalSpec();
  const stopwords = buildStopwordSet(spec);
  const constants = specConstants(spec);
  const es = new Map<string, string[]>();
  const en = new Map<string, string[]>();
  for (const rule of rules) {
    const tokens = tokenize([...rule.tags, ...rule.scope].join(" "), stopwords, constants);
    const target = rule.locale === "es" ? es : en;
    for (const token of tokens) {
      target.set(token, [...(target.get(token) ?? []), rule.id]);
    }
  }
  return { es, en };
}

export function validateCorpusThemesAndLabels(rules: readonly CorpusRule[], errors: MutableValidation): void {
  for (const rule of rules) {
    const indexable = normalizeForCheck([rule.id, rule.title, ...rule.tags, ...rule.scope, rule.body].join(" "));
    const collapsed = indexable.replaceAll(/[^a-z0-9]+/gu, " ").trim();
    for (const root of FORBIDDEN_ROOTS) {
      if (collapsed.includes(root)) {
        addError(errors, ruleFile(rule.id), "indexable_fields", `forbidden theme root present: ${root}`);
      }
    }
  }
  const latency = loadLatencyRules();
  for (const [label, rulesAll] of [
    ["corpus30", rules],
    ["corpus100", [...rules, ...latency]],
  ] as const) {
    const sets = labelTokenSets(rulesAll);
    for (const [token, esIds] of sets.es) {
      const enIds = sets.en.get(token);
      if (enIds !== undefined) {
        addError(
          errors,
          CORPUS_FILE,
          label,
          `tags/scope token overlap across languages: ${token} (${esIds.join(",")} vs ${enIds.join(",")})`,
        );
      }
    }
  }
}
