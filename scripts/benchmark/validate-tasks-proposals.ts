import { benchmarkDataRelativePath, loadCorpusRules, loadFixtureDefinitions, loadProposalTasks } from "./data.ts";
import type { ProposalTask } from "./task-types.ts";
import { addError, containsProposalIdLiteral, isStringArray, type MutableValidation } from "./validation-types.ts";

const PROPOSALS_FILE = benchmarkDataRelativePath("proposals", "tasks.json");
const ARCHETYPES = ["A", "B", "C", "D"] as const;
const KINDS = ["create", "update", "deprecate"] as const;
const CELL_SPLITS: Readonly<Record<string, string>> = {
  "A-create": "dev",
  "A-update": "dev",
  "A-deprecate": "holdout",
  "B-create": "dev",
  "B-update": "holdout",
  "B-deprecate": "holdout",
  "C-create": "holdout",
  "C-update": "dev",
  "C-deprecate": "dev",
  "D-create": "holdout",
  "D-update": "holdout",
  "D-deprecate": "dev",
};
const TARGET_RULES: Readonly<Record<string, string>> = {
  "A-update": "REG-FAC-001",
  "B-update": "REG-FAC-001",
  "C-update": "REG-PRI-001",
  "D-update": "REG-DEV-001",
  "A-deprecate": "REG-RRH-002",
  "B-deprecate": "REG-DES-002",
  "C-deprecate": "REG-ENV-002",
  "D-deprecate": "REG-ENV-002",
};
const EN_TARGET_RULES: Readonly<Record<string, string>> = {
  "A-update": "REG-BIL-001",
  "B-update": "REG-BIL-001",
  "C-update": "REG-PRV-001",
  "D-update": "REG-RET-001",
  "A-deprecate": "REG-HRM-002",
  "B-deprecate": "REG-DIS-002",
  "C-deprecate": "REG-SHI-002",
  "D-deprecate": "REG-SHI-002",
};
const CONDITIONAL_PATTERN = /si el usuario|if the user|si el cliente|if the customer|cuando el usuario lo exija/iu;

function checkGoldenFields(task: ProposalTask, errors: MutableValidation): void {
  const golden = task.golden;
  if (golden.obligation.trim() === "" || golden.scope.trim() === "") {
    addError(errors, PROPOSALS_FILE, task.id, "golden obligation and scope are required");
  }
  for (const key of [
    "limits",
    "exceptions",
    "required_terms",
    "forbidden_technical_examples",
    "must_not_invent",
  ] as const) {
    if (!isStringArray(golden[key])) {
      addError(errors, PROPOSALS_FILE, task.id, `golden.${key} must be a string array`);
    }
  }
  if (golden.required_terms.length === 0) {
    addError(errors, PROPOSALS_FILE, task.id, "golden.required_terms must not be empty");
  }
  for (const term of golden.required_terms) {
    if (term.trim() === "" || CONDITIONAL_PATTERN.test(term)) {
      addError(errors, PROPOSALS_FILE, task.id, `required term is empty or conditional: ${term}`);
    }
  }
  if (golden.forbidden_technical_examples.length === 0) {
    addError(errors, PROPOSALS_FILE, task.id, "golden.forbidden_technical_examples must not be empty");
  }
}

function checkTaskIdentity(task: ProposalTask, errors: MutableValidation): void {
  const cell = `${task.archetype}-${task.kind}`;
  const expectedLocale = task.id.includes("-ES-") ? "es" : "en-US";
  if (task.id !== `LANG-${task.locale === "es" ? "ES" : "EN"}-${task.archetype}-${task.kind.toUpperCase()}`) {
    addError(errors, PROPOSALS_FILE, task.id, "task id mismatch");
  }
  if (task.locale !== expectedLocale) {
    addError(errors, PROPOSALS_FILE, task.id, "locale mismatch");
  }
  if (task.mirror_pair_id !== `LANG-${task.archetype}-${task.kind.toUpperCase()}`) {
    addError(errors, PROPOSALS_FILE, task.id, "mirror_pair_id mismatch");
  }
  if (CELL_SPLITS[cell] !== task.split) {
    addError(errors, PROPOSALS_FILE, task.id, `split for ${cell} must be ${CELL_SPLITS[cell] ?? "?"}`);
  }
}

function checkTaskTarget(input: {
  readonly task: ProposalTask;
  readonly corpusById: ReadonlyMap<string, { readonly status: string; readonly locale: string }>;
  readonly fixtureIds: ReadonlySet<string>;
  readonly errors: MutableValidation;
}): void {
  const { task, errors } = input;
  if (task.profile !== "full" || task.fixture !== "corpus-full" || !input.fixtureIds.has(task.fixture)) {
    addError(errors, PROPOSALS_FILE, task.id, "language tasks require profile full and fixture corpus-full");
  }
  const cell = `${task.archetype}-${task.kind}`;
  if (task.kind === "create") {
    if (task.target_rule_id !== null) {
      addError(errors, PROPOSALS_FILE, task.id, "create tasks must have null target_rule_id");
    }
  } else {
    const expectedTarget = task.locale === "es" ? TARGET_RULES[cell] : EN_TARGET_RULES[cell];
    if (task.target_rule_id !== expectedTarget) {
      addError(errors, PROPOSALS_FILE, task.id, `target_rule_id must be ${expectedTarget ?? "null"}`);
    }
    const target = task.target_rule_id === null ? undefined : input.corpusById.get(task.target_rule_id);
    if (target === undefined || target.locale !== task.locale || target.status !== "active") {
      addError(errors, PROPOSALS_FILE, task.id, "target rule must be active and in the task locale");
    }
  }
  if (
    task.new_rule_id !== null &&
    (input.corpusById.has(task.new_rule_id) || !/^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u.test(task.new_rule_id))
  ) {
    addError(errors, PROPOSALS_FILE, task.id, "new_rule_id must be absent from corpus and valid");
  }
}

function checkTaskClarification(task: ProposalTask, errors: MutableValidation): void {
  if (task.archetype !== "D") {
    if (task.clarification_if_asked !== null) {
      addError(errors, PROPOSALS_FILE, task.id, "only archetype D may define clarification_if_asked");
    }
    return;
  }
  if (task.clarification_if_asked === null) {
    addError(errors, PROPOSALS_FILE, task.id, "archetype D requires clarification_if_asked");
    return;
  }
  if (task.clarification_if_asked.trigger !== "agent_asks_for_missing_data") {
    addError(errors, PROPOSALS_FILE, task.id, "clarification trigger must be agent_asks_for_missing_data");
  }
  const keys = task.clarification_if_asked.expected_missing_keys;
  if (keys.length < 2 || new Set(keys).size !== keys.length || task.clarification_if_asked.reply.trim() === "") {
    addError(errors, PROPOSALS_FILE, task.id, "clarification requires distinct missing keys and a reply");
  }
}

function checkTaskText(task: ProposalTask, errors: MutableValidation): void {
  if (task.initial_user_message.trim() === "") {
    addError(errors, PROPOSALS_FILE, task.id, "initial_user_message is required");
  }
  if (/\bnorma_|mcp__norma__|REG-[A-Z]{3}-\d{3}\b/u.test(task.initial_user_message)) {
    addError(errors, PROPOSALS_FILE, task.id, "initial message must not name tools or rule ids");
  }
  if (task.archetype === "C") {
    const terms = task.golden.required_terms.join(" ").toLowerCase();
    if (!terms.includes("webhook") && !terms.includes("migración") && !terms.includes("migration")) {
      addError(errors, PROPOSALS_FILE, task.id, "archetype C must require webhook or migration/migración");
    }
  }
  if (CONDITIONAL_PATTERN.test(JSON.stringify(task))) {
    addError(errors, PROPOSALS_FILE, task.id, "task must not contain conditional required-term wording");
  }
  if (containsProposalIdLiteral(JSON.stringify(task))) {
    addError(errors, PROPOSALS_FILE, task.id, "task must not contain literal P-XXXX ids");
  }
}

function checkTask(input: {
  readonly task: ProposalTask;
  readonly corpusById: ReadonlyMap<string, { readonly status: string; readonly locale: string }>;
  readonly fixtureIds: ReadonlySet<string>;
  readonly errors: MutableValidation;
}): void {
  checkTaskIdentity(input.task, input.errors);
  checkTaskTarget(input);
  checkTaskClarification(input.task, input.errors);
  checkGoldenFields(input.task, input.errors);
  checkTaskText(input.task, input.errors);
}

function checkTaskCoverage(tasks: readonly ProposalTask[], errors: MutableValidation): void {
  for (const locale of ["es", "en-US"] as const) {
    const scoped = tasks.filter((task) => task.locale === locale);
    const dev = scoped.filter((task) => task.split === "dev").length;
    const holdout = scoped.filter((task) => task.split === "holdout").length;
    if (dev !== 6 || holdout !== 6) {
      addError(errors, PROPOSALS_FILE, locale, `expected 6 dev and 6 holdout tasks for ${locale}`);
    }
    for (const archetype of ARCHETYPES) {
      const archTasks = scoped.filter((task) => task.archetype === archetype);
      if (archTasks.length !== 3 || new Set(archTasks.map((task) => task.kind)).size !== 3) {
        addError(
          errors,
          PROPOSALS_FILE,
          `${locale}/${archetype}`,
          "each archetype requires create, update and deprecate once",
        );
      }
    }
    for (const kind of KINDS) {
      const kindTasks = scoped.filter((task) => task.kind === kind);
      const devKinds = kindTasks.filter((task) => task.split === "dev").length;
      if (kindTasks.length !== 4 || devKinds !== 2) {
        addError(errors, PROPOSALS_FILE, `${locale}/${kind}`, "each kind requires 4 tasks with 2 dev and 2 holdout");
      }
    }
  }
}

export function validateProposalTasks(errors: MutableValidation): void {
  const tasks = loadProposalTasks();
  if (!Array.isArray(tasks)) {
    addError(errors, PROPOSALS_FILE, "", "tasks.json must be an array");
    return;
  }
  errors.counts["proposal_tasks"] = tasks.length;
  if (tasks.length !== 24) {
    addError(errors, PROPOSALS_FILE, "", `expected 24 language tasks, found ${String(tasks.length)}`);
  }
  const corpusById = new Map(loadCorpusRules().map((rule) => [rule.id, rule]));
  const fixtureIds = new Set(loadFixtureDefinitions().map((fixture) => fixture.id));
  const ids = new Set<string>();
  for (const task of tasks) {
    if (ids.has(task.id)) {
      addError(errors, PROPOSALS_FILE, task.id, "duplicate task id");
    }
    ids.add(task.id);
    if (!ARCHETYPES.includes(task.archetype) || !KINDS.includes(task.kind)) {
      addError(errors, PROPOSALS_FILE, task.id, "invalid archetype or kind");
      continue;
    }
    checkTask({ task, corpusById, fixtureIds, errors });
  }
  for (const archetype of ARCHETYPES) {
    for (const kind of KINDS) {
      for (const locale of ["ES", "EN"] as const) {
        const id = `LANG-${locale}-${archetype}-${kind.toUpperCase()}`;
        if (!ids.has(id)) {
          addError(errors, PROPOSALS_FILE, "", `missing language task ${id}`);
        }
      }
    }
  }
  checkTaskCoverage(tasks, errors);
}
