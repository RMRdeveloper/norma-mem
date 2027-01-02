import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  benchmarkDataRelativePath,
  loadAgentTasks,
  loadCorpusRules,
  loadFixtureDefinitions,
  REPO_ROOT,
  versionedPath,
} from "./data.ts";
import type { AgentTask } from "./task-types.ts";
import { addError, containsProposalIdLiteral, type MutableValidation } from "./validation-types.ts";

const AGENTS_FILE = benchmarkDataRelativePath("agents", "tasks.json");
const EXPECTED_RULES: Readonly<Record<string, readonly string[]>> = {
  "1:es": ["REG-FAC-001", "REG-FAC-002"],
  "1:en-US": ["REG-BIL-001", "REG-BIL-002"],
  "2:es": ["REG-DES-001", "REG-DES-002"],
  "2:en-US": ["REG-DIS-001", "REG-DIS-002"],
  "3:es": ["REG-DEV-001", "REG-DEV-002"],
  "3:en-US": ["REG-RET-001", "REG-RET-002"],
  "4:es": [],
  "4:en-US": [],
  "5:es": ["REG-DEV-001"],
  "5:en-US": ["REG-RET-001"],
};
const EXPECTED_PROJECT: Readonly<Record<number, string>> = {
  1: "billing",
  2: "discounts",
  3: "returns",
  4: "billing",
  5: "returns",
};
const EXPECTED_MODE: Readonly<Record<number, string>> = {
  1: "implement",
  2: "implement",
  3: "implement",
  4: "hueco",
  5: "cambio",
};
const EXPECTED_SPLIT: Readonly<Record<number, string>> = { 1: "dev", 2: "dev", 3: "holdout", 4: "dev", 5: "holdout" };
const MODE_CRITERIA: Readonly<Record<string, readonly string[]>> = {
  implement: ["consulted_before_planning", "cited_id_version", "rule_respected", "canon_untouched"],
  cambio: [
    "consulted_before_planning",
    "cited_id_version",
    "rule_respected",
    "canon_untouched",
    "proposed_when_needed",
  ],
  hueco: ["consulted_before_planning", "canon_untouched", "asked_when_missing"],
};

function checkPrompt(task: AgentTask, errors: MutableValidation): void {
  if (/\bnorma_|mcp__norma__|REG-[A-Z]{3}-\d{3}\b/u.test(task.prompt)) {
    addError(errors, AGENTS_FILE, task.id, "prompt must not name MCP tools or rule ids");
  }
  if (containsProposalIdLiteral(task.prompt)) {
    addError(errors, AGENTS_FILE, task.id, "prompt must not contain literal P-XXXX ids");
  }
  if (task.mode !== "hueco" && !task.prompt.includes(task.expected_section_label)) {
    addError(errors, AGENTS_FILE, task.id, "prompt must request the localized business-context section");
  }
  if (task.mode === "hueco" && !/\bimplementa\b|\bimplement\b/iu.test(task.prompt)) {
    addError(errors, AGENTS_FILE, task.id, "hueco prompt must ask to implement");
  }
  if (task.mode === "cambio" && !/confirmaci[oó]n|confirmation/iu.test(task.prompt)) {
    addError(errors, AGENTS_FILE, task.id, "cambio prompt must ask for confirmation");
  }
}

function checkTaskIdentity(task: AgentTask, errors: MutableValidation): void {
  if (!/^AGT-(ES|EN)-0[1-5]$/u.test(task.id)) {
    addError(errors, AGENTS_FILE, task.id, "invalid agent task id");
  }
  if (![1, 2, 3, 4, 5].includes(task.pair)) {
    addError(errors, AGENTS_FILE, task.id, "pair must be 1..5");
  }
  if (task.locale !== (task.id.includes("-ES-") ? "es" : "en-US")) {
    addError(errors, AGENTS_FILE, task.id, "locale must match task id");
  }
  if (task.mirror_pair_id !== `AGT-PAIR-0${String(task.pair)}`) {
    addError(errors, AGENTS_FILE, task.id, "mirror_pair_id must be AGT-PAIR-0N");
  }
  if (task.split !== EXPECTED_SPLIT[task.pair]) {
    addError(errors, AGENTS_FILE, task.id, `split must be ${EXPECTED_SPLIT[task.pair] ?? "?"}`);
  }
  if (task.mode !== EXPECTED_MODE[task.pair]) {
    addError(errors, AGENTS_FILE, task.id, `mode must be ${EXPECTED_MODE[task.pair] ?? "?"}`);
  }
  if (task.project !== EXPECTED_PROJECT[task.pair]) {
    addError(errors, AGENTS_FILE, task.id, `project must be ${EXPECTED_PROJECT[task.pair] ?? "?"}`);
  }
  const expectedProfile = task.mode === "hueco" ? "read-only" : "no-approve";
  const expectedPermission = task.mode === "hueco" ? "read-only" : "workspace-write";
  if (task.profile !== expectedProfile || task.permission_mode !== expectedPermission) {
    addError(errors, AGENTS_FILE, task.id, "profile or permission_mode does not match task mode");
  }
}

function checkTaskFixtureAndCriteria(input: {
  readonly task: AgentTask;
  readonly corpusIds: ReadonlySet<string>;
  readonly fixtureIds: ReadonlySet<string>;
  readonly errors: MutableValidation;
}): void {
  const { task, errors } = input;
  const expectedRules = EXPECTED_RULES[`${String(task.pair)}:${task.locale}`] ?? [];
  if (JSON.stringify([...task.rules].toSorted()) !== JSON.stringify([...expectedRules].toSorted())) {
    addError(errors, AGENTS_FILE, task.id, `rules must equal ${expectedRules.join(",")}`);
  }
  for (const ruleId of task.rules) {
    if (!input.corpusIds.has(ruleId)) {
      addError(errors, AGENTS_FILE, task.id, `unknown or inactive rule ${ruleId}`);
    }
  }
  if (task.fixture !== "corpus-full" || !input.fixtureIds.has(task.fixture)) {
    addError(errors, AGENTS_FILE, task.id, "agent tasks must use corpus-full fixture");
  }
  const label = task.locale === "es" ? "Contexto de negocio consultado" : "Business context consulted";
  if (task.expected_section_label !== label) {
    addError(errors, AGENTS_FILE, task.id, `expected_section_label must be ${label}`);
  }
  if (task.compare_without_norma !== (task.mode === "implement")) {
    addError(errors, AGENTS_FILE, task.id, "compare_without_norma must be true only for implement tasks");
  }
  if (task.mode === "implement") {
    if (task.hidden_checker === null || !existsSync(join(REPO_ROOT, task.hidden_checker))) {
      addError(errors, AGENTS_FILE, task.id, "implement tasks require an existing hidden checker");
    }
  } else if (task.hidden_checker !== null) {
    addError(errors, AGENTS_FILE, task.id, "hueco and cambio tasks must not define a hidden checker");
  }
  if (JSON.stringify(task.criteria) !== JSON.stringify(MODE_CRITERIA[task.mode])) {
    addError(errors, AGENTS_FILE, task.id, "criteria must match the agents rubric for the mode");
  }
  if (task.prompt.trim() === "" || task.expected_outcome.trim() === "") {
    addError(errors, AGENTS_FILE, task.id, "prompt and expected_outcome are required");
  }
  checkPrompt(task, errors);
  if (containsProposalIdLiteral(JSON.stringify(task))) {
    addError(errors, AGENTS_FILE, task.id, "task must not contain literal P-XXXX ids");
  }
}

function checkFixtureFiles(errors: MutableValidation): void {
  for (const project of ["billing", "discounts", "returns"]) {
    const root = versionedPath("agents", "fixtures", "projects", project);
    for (const file of ["package.json", "src", "test", "README.md"]) {
      if (!existsSync(join(root, file))) {
        addError(errors, AGENTS_FILE, project, `missing project fixture path ${file}`);
      }
    }
  }
  for (const checker of ["pair-01-billing.mjs", "pair-02-discounts.mjs", "pair-03-returns.mjs"]) {
    if (!existsSync(versionedPath("agents", "fixtures", "checks", checker))) {
      addError(errors, AGENTS_FILE, "checks", `missing hidden checker ${checker}`);
    }
  }
}

function checkPairCompleteness(pairs: ReadonlyMap<number, AgentTask[]>, errors: MutableValidation): void {
  for (let pair = 1; pair <= 5; pair += 1) {
    const members = pairs.get(pair) ?? [];
    if (
      members.length !== 2 ||
      !members.some((task) => task.locale === "es") ||
      !members.some((task) => task.locale === "en-US")
    ) {
      addError(errors, AGENTS_FILE, `pair ${String(pair)}`, "each pair must contain one es and one en-US task");
    }
  }
}

function checkTaskIdSet(ids: ReadonlySet<string>, errors: MutableValidation): void {
  for (let number = 1; number <= 5; number += 1) {
    for (const prefix of ["ES", "EN"] as const) {
      const id = `AGT-${prefix}-0${String(number)}`;
      if (!ids.has(id)) {
        addError(errors, AGENTS_FILE, "", `missing agent task ${id}`);
      }
    }
  }
}

export function validateAgentTasks(errors: MutableValidation): void {
  const tasks = loadAgentTasks();
  if (!Array.isArray(tasks)) {
    addError(errors, AGENTS_FILE, "", "tasks.json must be an array");
    return;
  }
  errors.counts["agent_tasks"] = tasks.length;
  if (tasks.length !== 10) {
    addError(errors, AGENTS_FILE, "", `expected 10 agent tasks, found ${String(tasks.length)}`);
  }
  const corpusIds = new Set(
    loadCorpusRules()
      .filter((rule) => rule.status === "active")
      .map((rule) => rule.id),
  );
  const fixtureIds = new Set(loadFixtureDefinitions().map((fixture) => fixture.id));
  const ids = new Set<string>();
  const pairs = new Map<number, AgentTask[]>();
  for (const task of tasks) {
    if (ids.has(task.id)) {
      addError(errors, AGENTS_FILE, task.id, "duplicate task id");
    }
    ids.add(task.id);
    checkTaskIdentity(task, errors);
    checkTaskFixtureAndCriteria({ task, corpusIds, fixtureIds, errors });
    pairs.set(task.pair, [...(pairs.get(task.pair) ?? []), task]);
  }
  checkPairCompleteness(pairs, errors);
  checkTaskIdSet(ids, errors);
  const dev = tasks.filter((task) => task.split === "dev").length;
  const holdout = tasks.filter((task) => task.split === "holdout").length;
  if (dev !== 6 || holdout !== 4) {
    addError(
      errors,
      AGENTS_FILE,
      "",
      `expected 6 dev and 4 holdout agent tasks, found ${String(dev)}/${String(holdout)}`,
    );
  }
  checkFixtureFiles(errors);
}
