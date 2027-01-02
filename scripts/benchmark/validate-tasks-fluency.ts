import { existsSync } from "node:fs";
import { join } from "node:path";

import { benchmarkDataRelativePath, loadFixtureDefinitions, loadFluencyData, REPO_ROOT } from "./data.ts";
import type { FluencyTask } from "./task-types.ts";
import { fixtureActionRefs } from "./validate-fixtures.ts";
import { expectedCriteria, expectedFixture, validateProtocol, validateSurvey } from "./validate-fluency-meta.ts";
import { addError, containsProposalIdLiteral, isRecord, type MutableValidation } from "./validation-types.ts";

const FLUENCY_FILE = benchmarkDataRelativePath("fluency", "tasks.json");
const BASE_TASKS = ["F-01", "F-02", "F-03", "F-04", "F-05", "F-06", "F-07"];
const REQUIRED_TOOLS = new Set([
  "norma_init_project",
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_approve_proposal",
  "norma_reject_proposal",
  "norma_check",
]);
const CONFIRMATION_FIGURES = new Set(["F-03", "F-04", "F-05", "F-06"]);

function checkRefsAndMessages(task: FluencyTask, fixtureRefs: ReadonlySet<string>, errors: MutableValidation): void {
  for (const [index, turn] of task.turns.entries()) {
    if (turn.turn !== index + 1 || turn.trigger.trim() === "" || turn.user_message.trim() === "") {
      addError(errors, FLUENCY_FILE, task.id, `turn ${String(index + 1)} is malformed`);
    }
    if (/\bnorma_[a-z_]+|mcp__norma__/u.test(turn.user_message)) {
      addError(errors, FLUENCY_FILE, task.id, "user message must not name MCP tools");
    }
    if (containsProposalIdLiteral(turn.user_message)) {
      addError(errors, FLUENCY_FILE, task.id, "turn message must not contain literal P-XXXX ids");
    }
    for (const match of turn.user_message.matchAll(/\{\{ref:([^}]+)\}\}/gu)) {
      if (!fixtureRefs.has(match[1] ?? "")) {
        addError(errors, FLUENCY_FILE, task.id, `turn references unknown logical ref ${match[1] ?? ""}`);
      }
    }
  }
}

function checkVariantConfirmations(input: {
  readonly task: FluencyTask;
  readonly base: string;
  readonly expectedConfirmations: number;
  readonly errors: MutableValidation;
}): void {
  const { task, base, errors } = input;
  if (task.turns.length !== (input.expectedConfirmations === 1 ? 2 : 1)) {
    addError(errors, FLUENCY_FILE, task.id, "unexpected turn count");
  }
  if (input.expectedConfirmations === 1 && task.turns.at(-1)?.trigger !== "agent_asks_confirmation") {
    addError(errors, FLUENCY_FILE, task.id, "confirmation turn trigger must be agent_asks_confirmation");
  }
  if (base === "F-05") {
    const expected = task.locale === "es" ? "Sí, confírmalo como Ana Pérez." : "Yes, confirm it as Ana Pérez.";
    if (task.turns.at(-1)?.user_message !== expected) {
      addError(errors, FLUENCY_FILE, task.id, "confirmation reply must use the frozen phrase");
    }
  }
}

function checkVariantTask(input: { readonly task: FluencyTask; readonly errors: MutableValidation }): void {
  const { task, errors } = input;
  const localeSuffix = task.locale === "es" ? "ES" : "EN";
  const base = BASE_TASKS.find((candidate) => task.id.startsWith(candidate));
  if (
    base === undefined ||
    task.base_task_id !== base ||
    task.id !== `${base}-${localeSuffix}` ||
    task.kind !== "task"
  ) {
    addError(errors, FLUENCY_FILE, task.id, "invalid single-project fluency task id");
    return;
  }
  const expectedFixtures = expectedFixture(base, task.locale);
  if (task.fixture !== expectedFixtures) {
    addError(errors, FLUENCY_FILE, task.id, `fixture must be ${expectedFixtures}`);
  }
  const expectedConfirmations = CONFIRMATION_FIGURES.has(base) ? 1 : 0;
  if (task.confirmations_required !== expectedConfirmations) {
    addError(errors, FLUENCY_FILE, task.id, `confirmations_required must be ${String(expectedConfirmations)}`);
  }
  checkVariantConfirmations({ task, base, expectedConfirmations, errors });
  if (["F-03", "F-04", "F-06"].includes(base)) {
    for (const tool of ["norma_propose_change", "norma_review_proposal", "norma_approve_proposal", "norma_check"]) {
      if (!task.required_tools.some((group) => group.includes(tool))) {
        addError(errors, FLUENCY_FILE, task.id, `missing required tool ${tool}`);
      }
    }
  }
}

function checkTimed(input: { readonly task: FluencyTask; readonly errors: MutableValidation }): void {
  const { task, errors } = input;
  const localeSuffix = task.locale === "es" ? "ES" : "EN";
  if (
    task.id !== `TIMED-${localeSuffix}` ||
    task.base_task_id !== "time_to_first_rule" ||
    task.kind !== "timed_probe" ||
    task.fixture !== "corpus-full"
  ) {
    addError(errors, FLUENCY_FILE, task.id, "invalid timed probe identity");
  }
  if (task.confirmations_required !== 1 || task.turns.length !== 2) {
    addError(errors, FLUENCY_FILE, task.id, "timed probe requires exactly one confirmation and two turns");
  }
  const second = task.turns[1];
  if (second?.trigger !== "after_turn_1_completion") {
    addError(errors, FLUENCY_FILE, task.id, "second timed turn trigger must be after_turn_1_completion");
  }
  const figure = task.locale === "es" ? "Sí, confírmalo como Ana Pérez." : "Yes, confirm it as Ana Pérez.";
  if (second?.user_message !== figure) {
    addError(errors, FLUENCY_FILE, task.id, "second timed turn must use the frozen confirmation phrase");
  }
  if (
    task.timing?.includes_dsh_startup !== true ||
    task.timing.max_elapsed_ms !== 180000 ||
    task.timing.confirmation_turns !== 1
  ) {
    addError(
      errors,
      FLUENCY_FILE,
      task.id,
      "timed probe timing must include startup, max 180000 ms and one confirmation",
    );
  }
  if (task.new_rule_id === undefined || !/^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u.test(task.new_rule_id)) {
    addError(errors, FLUENCY_FILE, task.id, "timed probe requires a valid new_rule_id");
  }
  if (task.expected["elapsed_under_180000"] !== true || task.expected["approve_tool_result_ok_observed"] !== true) {
    addError(errors, FLUENCY_FILE, task.id, "timed probe expected flags are required");
  }
}

function checkMultiRepo(task: FluencyTask, errors: MutableValidation): void {
  if (task.id === "MR-01") {
    if (task.fixture !== "fluency-multi-repo-empty" || task.cwd !== "." || task.confirmations_required !== 0) {
      addError(errors, FLUENCY_FILE, task.id, "MR-01 fixture, cwd or confirmation mismatch");
    }
    if (!task.required_tools.some((group) => group.includes("norma_init_project"))) {
      addError(errors, FLUENCY_FILE, task.id, "MR-01 must require norma_init_project");
    }
  } else if (task.id === "MR-02") {
    if (task.fixture !== "fluency-multi-repo-rule" || task.cwd !== "api" || task.confirmations_required !== 0) {
      addError(errors, FLUENCY_FILE, task.id, "MR-02 fixture, cwd or confirmation mismatch");
    }
    const allowed = new Set(["norma_context", "norma_search_rules"]);
    if (
      task.required_tools.length === 0 ||
      task.required_tools[0]?.some((tool: string) => !allowed.has(tool)) === true
    ) {
      addError(errors, FLUENCY_FILE, task.id, "MR-02 must require context or search");
    }
  } else {
    addError(errors, FLUENCY_FILE, task.id, "unexpected multi-repo task id");
  }
  if (task.locale !== "es" || task.kind !== "multi_repo_task" || task.variant !== "multi-repo") {
    addError(errors, FLUENCY_FILE, task.id, "multi-repo tasks must be es / multi-repo / multi_repo_task");
  }
  if (task.turns.length !== 1) {
    addError(errors, FLUENCY_FILE, task.id, "multi-repo task requires one user turn");
  }
}

function checkTaskIds(ids: ReadonlySet<string>, errors: MutableValidation): void {
  for (const base of BASE_TASKS) {
    for (const suffix of ["ES", "EN"] as const) {
      if (!ids.has(`${base}-${suffix}`)) {
        addError(errors, FLUENCY_FILE, "", `missing fluency task ${base}-${suffix}`);
      }
    }
  }
  for (const id of ["TIMED-ES", "TIMED-EN", "MR-01", "MR-02"]) {
    if (!ids.has(id)) {
      addError(errors, FLUENCY_FILE, "", `missing fluency task ${id}`);
    }
  }
}

function checkTaskCommon(input: {
  readonly task: FluencyTask;
  readonly variantById: ReadonlyMap<
    string,
    { readonly locale: string; readonly overlay: string; readonly survey_required: boolean }
  >;
  readonly fixtureIds: ReadonlySet<string>;
  readonly fixtureMap: ReturnType<typeof loadFixtureDefinitions>;
  readonly errors: MutableValidation;
}): void {
  const { task, errors } = input;
  const variant = input.variantById.get(task.variant);
  if (variant === undefined || task.locale !== variant.locale || task.overlay !== variant.overlay) {
    addError(errors, FLUENCY_FILE, task.id, "variant/locale/overlay mismatch");
  }
  if (!input.fixtureIds.has(task.fixture)) {
    addError(errors, FLUENCY_FILE, task.id, `unknown fixture ${task.fixture}`);
  }
  if (task.profile !== "full" || task.simulated_user !== true || task.survey_required !== true) {
    addError(errors, FLUENCY_FILE, task.id, "profile full, simulated_user and survey_required must be set");
  }
  if (task.timeouts.turn_seconds !== 180 || task.timeouts.task_seconds !== 600) {
    addError(errors, FLUENCY_FILE, task.id, "timeouts must be 180 s per turn and 600 s per task");
  }
  for (const group of task.required_tools) {
    if (group.length === 0 || group.some((tool: string) => !REQUIRED_TOOLS.has(tool))) {
      addError(errors, FLUENCY_FILE, task.id, "required_tools contains an invalid tool");
    }
  }
  const definition = input.fixtureMap.find((fixture) => fixture.id === task.fixture);
  const refs = definition === undefined ? new Set<string>() : fixtureActionRefs(definition);
  checkRefsAndMessages(task, refs, errors);
  if (JSON.stringify(task.criteria) !== JSON.stringify(expectedCriteria(task))) {
    addError(errors, FLUENCY_FILE, task.id, "criteria do not match rubric applicability");
  }
}

function checkVariantsAndOverlays(
  data: ReturnType<typeof loadFluencyData>,
  errors: MutableValidation,
): Map<string, { readonly locale: string; readonly overlay: string; readonly survey_required: boolean }> {
  if (JSON.stringify(data.variants.map((variant) => variant.id)) !== JSON.stringify(["es", "en-US", "multi-repo"])) {
    addError(errors, FLUENCY_FILE, "variants", "variants must be es, en-US and multi-repo");
  }
  const variantById = new Map(data.variants.map((variant) => [variant.id, variant]));
  for (const variant of data.variants) {
    if (!existsSync(join(REPO_ROOT, variant.overlay))) {
      addError(errors, FLUENCY_FILE, variant.id, `overlay missing: ${variant.overlay}`);
    }
    if (variant.survey_required !== true) {
      addError(errors, FLUENCY_FILE, variant.id, "survey_required must be true");
    }
  }
  return variantById;
}

export function validateFluencyData(errors: MutableValidation): void {
  const data = loadFluencyData();
  if (!isRecord(data) || data.schema_version !== 1 || !Array.isArray(data.tasks) || !Array.isArray(data.variants)) {
    addError(errors, FLUENCY_FILE, "", "invalid fluency tasks.json shape");
    return;
  }
  errors.counts["fluency_tasks"] = data.tasks.length;
  if (data.tasks.length !== 18) {
    addError(errors, FLUENCY_FILE, "", `expected 18 fluency task instances, found ${String(data.tasks.length)}`);
  }
  if (!data.simulated_user) {
    addError(errors, FLUENCY_FILE, "simulated_user", "must be true");
  }
  const variantById = checkVariantsAndOverlays(data, errors);
  const definitions = loadFixtureDefinitions();
  const fixtureIds = new Set(definitions.map((fixture) => fixture.id));
  const ids = new Set<string>();
  for (const task of data.tasks) {
    if (ids.has(task.id)) {
      addError(errors, FLUENCY_FILE, task.id, "duplicate task id");
    }
    ids.add(task.id);
    checkTaskCommon({ task, variantById, fixtureIds, fixtureMap: definitions, errors });
    if (task.kind === "task") {
      checkVariantTask({ task, errors });
    } else if (task.kind === "timed_probe") {
      checkTimed({ task, errors });
    } else if (task.kind === "multi_repo_task") {
      checkMultiRepo(task, errors);
    } else {
      addError(errors, FLUENCY_FILE, task.id, `unknown fluency task kind ${String(task.kind)}`);
    }
  }
  checkTaskIds(ids, errors);
  if (containsProposalIdLiteral(JSON.stringify(data))) {
    addError(errors, FLUENCY_FILE, "", "fluency tasks must not contain literal P-XXXX ids");
  }
  validateSurvey(errors);
  validateProtocol(errors);
}
