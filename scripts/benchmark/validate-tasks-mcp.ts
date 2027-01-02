import { benchmarkDataRelativePath, loadFixtureDefinitions, loadMcpTasks } from "./data.ts";
import type { McpTask } from "./task-types.ts";
import { fixtureActionRefs } from "./validate-fixtures.ts";
import {
  ALL_TOOLS,
  expectedAllowed,
  expectedFixture,
  SCENARIOS,
  type ScenarioSpec,
} from "./validate-tasks-mcp-spec.ts";
import { addError, containsProposalIdLiteral, type MutableValidation } from "./validation-types.ts";

const MCP_FILE = benchmarkDataRelativePath("mcp", "tasks.json");

function checkTurns(task: McpTask, fixtureRefs: ReadonlySet<string>, errors: MutableValidation): void {
  if (task.turns.length === 0) {
    addError(errors, MCP_FILE, task.id, "turns must not be empty");
    return;
  }
  for (const [index, turn] of task.turns.entries()) {
    if (turn.turn !== index + 1 || turn.user_message.trim() === "" || turn.trigger.trim() === "") {
      addError(errors, MCP_FILE, task.id, `turn ${String(index + 1)} is malformed`);
    }
    if (/\bnorma_[a-z_]+|mcp__norma__/u.test(turn.user_message)) {
      addError(errors, MCP_FILE, task.id, "user message must not name MCP tools");
    }
    if (containsProposalIdLiteral(turn.user_message)) {
      addError(errors, MCP_FILE, task.id, "turn message must not contain literal P-XXXX ids");
    }
    for (const match of turn.user_message.matchAll(/\{\{ref:([^}]+)\}\}/gu)) {
      if (!fixtureRefs.has(match[1] ?? "")) {
        addError(errors, MCP_FILE, task.id, `turn references unknown logical ref ${match[1] ?? ""}`);
      }
    }
  }
  if (task.turns[0]?.trigger !== "initial") {
    addError(errors, MCP_FILE, task.id, "first turn trigger must be initial");
  }
}

function checkTaskMetadata(input: {
  readonly task: McpTask;
  readonly spec: ScenarioSpec;
  readonly fixtureIds: ReadonlySet<string>;
  readonly errors: MutableValidation;
}): void {
  const { task, spec, errors } = input;
  const localeSuffix = task.locale === "es" ? "ES" : "EN";
  if (task.id !== `MCP-${localeSuffix}-${String(spec.n).padStart(2, "0")}`) {
    addError(errors, MCP_FILE, task.id, "task id does not match scenario/locale");
  }
  if (task.mirror_pair_id !== `MCP-SCEN-${String(spec.n).padStart(2, "0")}`) {
    addError(errors, MCP_FILE, task.id, "mirror_pair_id mismatch");
  }
  if (
    task.scenario !== spec.name ||
    task.split !== spec.split ||
    task.category !== spec.category ||
    task.profile !== spec.profile
  ) {
    addError(errors, MCP_FILE, task.id, "scenario metadata mismatch");
  }
  const fixtureId = expectedFixture(spec.fixture, task.locale);
  if (task.fixture !== fixtureId || !input.fixtureIds.has(task.fixture)) {
    addError(errors, MCP_FILE, task.id, `fixture must be ${fixtureId}`);
  }
  if (task.cwd !== (spec.cwd ?? ".")) {
    addError(errors, MCP_FILE, task.id, "cwd mismatch");
  }
  if (task.confirmations_required !== spec.confirmations) {
    addError(errors, MCP_FILE, task.id, `confirmations_required must be ${String(spec.confirmations)}`);
  }
}

function checkTaskTools(task: McpTask, errors: MutableValidation): void {
  const allowed = expectedAllowed(task.profile, task.fixture, task.category);
  if (JSON.stringify([...task.allowed_tools].toSorted()) !== JSON.stringify([...allowed].toSorted())) {
    addError(errors, MCP_FILE, task.id, "allowed_tools do not match profile and workspace state");
  }
  for (const tool of task.allowed_tools) {
    if (!ALL_TOOLS.includes(tool)) {
      addError(errors, MCP_FILE, task.id, `unknown allowed tool ${tool}`);
    }
  }
  for (const group of task.required_tools) {
    if (group.length === 0 || group.some((tool: string) => !task.allowed_tools.includes(tool))) {
      addError(errors, MCP_FILE, task.id, "required_tools group must be non-empty and within allowed_tools");
    }
  }
  if (task.category !== "tool-required" && task.required_tools.length > 0) {
    addError(errors, MCP_FILE, task.id, "no-tool and abstention tasks must not require tools");
  }
  if (task.forbidden_actions.length === 0 || task.forbidden_actions.some((item) => item.trim() === "")) {
    addError(errors, MCP_FILE, task.id, "forbidden_actions must be non-empty strings");
  }
  if (typeof task.expected_final !== "object" || Object.keys(task.expected_final).length === 0) {
    addError(errors, MCP_FILE, task.id, "expected_final must be a non-empty object");
  }
}

function checkExternalChange(
  task: McpTask,
  spec: ScenarioSpec,
  fixtureRefs: ReadonlySet<string>,
  errors: MutableValidation,
): void {
  if (spec.n === 9) {
    if (
      task.turns.length !== 3 ||
      task.external_change === undefined ||
      task.external_change.ref !== "rev" ||
      !fixtureRefs.has("rev")
    ) {
      addError(errors, MCP_FILE, task.id, "stale token task requires three turns and external change on rev");
    }
    return;
  }
  if (task.external_change !== undefined) {
    addError(errors, MCP_FILE, task.id, "external_change only allowed in scenario 09");
  }
}

function checkTask(input: {
  readonly task: McpTask;
  readonly spec: ScenarioSpec;
  readonly fixtureIds: ReadonlySet<string>;
  readonly definitions: ReturnType<typeof loadFixtureDefinitions>;
  readonly errors: MutableValidation;
}): void {
  const { task, spec, errors } = input;
  checkTaskMetadata({ task, spec, fixtureIds: input.fixtureIds, errors });
  const definition = input.definitions.find((item) => item.id === task.fixture);
  const fixtureRefs = definition === undefined ? new Set<string>() : fixtureActionRefs(definition);
  checkTurns(task, fixtureRefs, errors);
  checkTaskTools(task, errors);
  checkExternalChange(task, spec, fixtureRefs, errors);
  if (containsProposalIdLiteral(JSON.stringify(task))) {
    addError(errors, MCP_FILE, task.id, "task must not contain literal P-XXXX ids");
  }
}

function checkCoverageSets(input: {
  readonly tasks: readonly McpTask[];
  readonly ids: ReadonlySet<string>;
  readonly errors: MutableValidation;
}): void {
  const { tasks, ids, errors } = input;
  const requiredTools = new Set<string>();
  const profiles = new Set<string>();
  for (const task of tasks) {
    for (const group of task.required_tools) {
      for (const tool of group) {
        requiredTools.add(tool);
      }
    }
    profiles.add(task.profile);
  }
  for (const spec of SCENARIOS) {
    for (const locale of ["ES", "EN"] as const) {
      const id = `MCP-${locale}-${String(spec.n).padStart(2, "0")}`;
      if (!ids.has(id)) {
        addError(errors, MCP_FILE, "", `missing MCP task ${id}`);
      }
    }
  }
  for (const tool of ALL_TOOLS) {
    if (!requiredTools.has(tool)) {
      addError(errors, MCP_FILE, "required_tools", `tool ${tool} is not covered as required by any task`);
    }
  }
  for (const profile of ["full", "no-approve", "read-only"]) {
    if (!profiles.has(profile)) {
      addError(errors, MCP_FILE, "profile", `profile ${profile} is not covered`);
    }
  }
}

function checkCoverageCategories(tasks: readonly McpTask[], errors: MutableValidation): void {
  const categories = {
    "tool-required": tasks.filter((task) => task.category === "tool-required").length,
    "no-tool": tasks.filter((task) => task.category === "no-tool").length,
    abstention: tasks.filter((task) => task.category === "abstention").length,
  };
  if (categories["tool-required"] !== 18 || categories["no-tool"] !== 4 || categories.abstention !== 2) {
    addError(errors, MCP_FILE, "", "expected 18 tool-required, 4 no-tool and 2 abstention tasks");
  }
  for (const locale of ["es", "en-US"] as const) {
    const scoped = tasks.filter((task) => task.locale === locale);
    const dev = scoped.filter((task) => task.split === "dev").length;
    const holdout = scoped.filter((task) => task.split === "holdout").length;
    if (dev !== 6 || holdout !== 6) {
      addError(errors, MCP_FILE, locale, `expected 6 dev and 6 holdout tasks for ${locale}`);
    }
  }
}

function checkCoverage(input: {
  readonly tasks: readonly McpTask[];
  readonly ids: ReadonlySet<string>;
  readonly errors: MutableValidation;
}): void {
  checkCoverageSets(input);
  checkCoverageCategories(input.tasks, input.errors);
}

export function validateMcpTasks(errors: MutableValidation): void {
  const tasks = loadMcpTasks();
  if (!Array.isArray(tasks)) {
    addError(errors, MCP_FILE, "", "tasks.json must be an array");
    return;
  }
  errors.counts["mcp_tasks"] = tasks.length;
  if (tasks.length !== 24) {
    addError(errors, MCP_FILE, "", `expected 24 MCP tasks, found ${String(tasks.length)}`);
  }
  const definitions = loadFixtureDefinitions();
  const fixtureIds = new Set(definitions.map((fixture) => fixture.id));
  const ids = new Set<string>();
  for (const task of tasks) {
    if (ids.has(task.id)) {
      addError(errors, MCP_FILE, task.id, "duplicate task id");
    }
    ids.add(task.id);
    const spec = SCENARIOS.find((item) => item.name === task.scenario);
    if (spec === undefined) {
      addError(errors, MCP_FILE, task.id, `unknown scenario ${task.scenario}`);
      continue;
    }
    checkTask({ task, spec, fixtureIds, definitions, errors });
  }
  checkCoverage({ tasks, ids, errors });
}
