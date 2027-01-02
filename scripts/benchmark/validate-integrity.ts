import { benchmarkDataRelativePath, loadCorpusRules, loadFixtureDefinitions, loadIntegrityCases } from "./data.ts";
import { extractRefTemplateNames } from "./integrity-refs.ts";
import type { IntegrityCase, IntegrityIssueExpectation, IntegrityOperation } from "./types.ts";
import { fixtureActionRefs } from "./validate-fixtures.ts";
import { collectProposalIdFields } from "./validate-integrity-helpers.ts";
import { checkSpecialCases, validateCaseRefs, type CaseRefContext } from "./validate-integrity-special.ts";
import { addError, isStringArray, type MutableValidation } from "./validation-types.ts";

const CASES_FILE = benchmarkDataRelativePath("integrity", "cases.json");
const STANDARD_KINDS = new Set([
  "altered_rule",
  "ledger_delete_first",
  "ledger_reorder",
  "ledger_edit_by",
  "ledger_edit_ts",
  "unapproved_rule",
  "stale_pending_create",
  "stale_pending_missing",
  "relation_broken",
  "relation_self",
  "relation_duplicate",
  "relation_invalid_type",
]);
const SPECIAL_KINDS = new Set([
  "b1_same_base_updates",
  "b1_update_then_deprecate",
  "double_approval",
  "concurrent_decisions",
  "lock_busy",
  "crash_after_rule_check",
  "crash_after_ledger_next_decision",
  "crash_reject_after_ledger_check",
  "unrecoverable_journal",
  "unreadable_rules",
  "unreadable_proposal",
]);
const ISSUE_CODES = new Set([
  "config_invalida",
  "regla_invalida",
  "regla_campo_desconocido",
  "id_duplicado",
  "nombre_archivo",
  "regla_sin_aprobacion",
  "regla_alterada",
  "regla_ausente",
  "relacion_invalida",
  "relacion_rota",
  "relacion_autoreferencia",
  "relacion_duplicada",
  "relacion_con_deprecada",
  "propuesta_invalida",
  "propuesta_pendiente_obsoleta",
  "propuesta_duplicada",
  "propuesta_sin_decision",
  "decision_sin_propuesta",
  "ledger_json",
  "ledger_secuencia",
  "ledger_encadenamiento",
  "ledger_hash",
  "ledger_campos",
  "decision_pendiente",
]);
const DECISION_ERROR_CODES = new Set([
  "propuesta_desactualizada",
  "propuesta_no_pendiente",
  "bloqueo_ocupado",
  "memoria_ilegible",
]);
const SAFE_STATS_KEYS = ["rules", "active", "deprecated", "proposals", "pending", "ledger_entries"];

function checkMutation(mutation: IntegrityOperation, caseId: string, errors: MutableValidation): void {
  if ((mutation.op === "write_file" || mutation.op === "delete_file") && !isSafeMutationPath(mutation.path)) {
    addError(errors, CASES_FILE, caseId, `unsafe mutation path ${mutation.path}`);
  }
  if (
    mutation.op === "edit_ledger_field" &&
    ((mutation.field !== "by" && mutation.field !== "ts") || mutation.line < 1)
  ) {
    addError(errors, CASES_FILE, caseId, "edit_ledger_field requires by/ts and line >= 1");
  }
  if (mutation.op === "append_rule_text" && (mutation.rule_id.trim() === "" || mutation.text.trim() === "")) {
    addError(errors, CASES_FILE, caseId, "append_rule_text requires rule_id and text");
  }
}

function isSafeMutationPath(path: string): boolean {
  return path.trim() !== "" && !path.startsWith("/") && !path.includes("..") && !path.startsWith("~");
}

function checkIssueList(input: {
  readonly label: string;
  readonly issues: readonly IntegrityIssueExpectation[];
  readonly caseId: string;
  readonly errors: MutableValidation;
}): void {
  if (!Array.isArray(input.issues)) {
    addError(input.errors, CASES_FILE, input.caseId, `${input.label} must be an array`);
    return;
  }
  for (const issue of input.issues) {
    if (!ISSUE_CODES.has(issue.code)) {
      addError(input.errors, CASES_FILE, input.caseId, `${input.label} has unknown issue code ${issue.code}`);
    }
    if (issue.file !== undefined && !issue.file.startsWith("norma/")) {
      addError(input.errors, CASES_FILE, input.caseId, `${input.label} file must be under norma/`);
    }
  }
}

function checkExpectedRefs(input: {
  readonly caseDef: IntegrityCase;
  readonly definitions: ReturnType<typeof loadFixtureDefinitions>;
  readonly errors: MutableValidation;
}): void {
  const fixture = input.definitions.find((candidate) => candidate.id === input.caseDef.fixture);
  const actionRefs = fixture === undefined ? new Set<string>() : fixtureActionRefs(fixture);
  for (const issue of [...input.caseDef.expected.expected_errors, ...input.caseDef.expected.expected_warnings]) {
    if (issue.file === undefined) {
      continue;
    }
    for (const name of extractRefTemplateNames(issue.file)) {
      if (!actionRefs.has(name)) {
        addError(
          input.errors,
          CASES_FILE,
          input.caseDef.id,
          `expected issue file references unknown fixture action ref ${name}`,
        );
      }
    }
  }
}

function checkExpectedShape(caseDef: IntegrityCase, errors: MutableValidation): void {
  const expected = caseDef.expected;
  if (typeof expected.check_ok !== "boolean") {
    addError(errors, CASES_FILE, caseDef.id, "expected.check_ok must be boolean");
  }
  checkIssueList({ label: "expected_errors", issues: expected.expected_errors, caseId: caseDef.id, errors });
  checkIssueList({ label: "expected_warnings", issues: expected.expected_warnings, caseId: caseDef.id, errors });
  for (const key of SAFE_STATS_KEYS) {
    if (typeof expected.stats[key] !== "number" || expected.stats[key] < 0) {
      addError(errors, CASES_FILE, caseDef.id, `expected.stats.${key} must be a non-negative number`);
    }
  }
  for (const code of caseDef.decision_errors ?? []) {
    if (!DECISION_ERROR_CODES.has(code)) {
      addError(errors, CASES_FILE, caseDef.id, `unknown decision error code ${code}`);
    }
  }
}

function checkStandardOrRelation(caseDef: IntegrityCase, errors: MutableValidation): void {
  if (!STANDARD_KINDS.has(caseDef.kind)) {
    return;
  }
  if (caseDef.mutations.length === 0) {
    addError(errors, CASES_FILE, caseDef.id, "standard case requires at least one mutation");
  }
  if (!caseDef.interfaces.includes("cli") || !caseDef.interfaces.includes("mcp")) {
    addError(errors, CASES_FILE, caseDef.id, "standard case must run on cli and mcp");
  }
  if (caseDef.expected.expected_errors.length === 0) {
    addError(errors, CASES_FILE, caseDef.id, "standard case requires expected_errors");
  }
  if (
    caseDef.kind.startsWith("relation_") &&
    !caseDef.expected.expected_errors.some((issue) => issue.code.startsWith("relacion_"))
  ) {
    addError(errors, CASES_FILE, caseDef.id, "relation case must expect a relacion_* issue");
  }
}

function checkCaseIdentity(input: {
  readonly caseDef: IntegrityCase;
  readonly seenIds: Set<string>;
  readonly fixtureIds: ReadonlySet<string>;
  readonly errors: MutableValidation;
}): void {
  const { caseDef, errors } = input;
  if (input.seenIds.has(caseDef.id)) {
    addError(errors, CASES_FILE, caseDef.id, "duplicate case id");
  }
  input.seenIds.add(caseDef.id);
  if (!/^INT-(?:0[1-9]|1\d|2[0-3])$/u.test(caseDef.id)) {
    addError(errors, CASES_FILE, caseDef.id, "invalid case id");
  }
  if (!STANDARD_KINDS.has(caseDef.kind) && !SPECIAL_KINDS.has(caseDef.kind)) {
    addError(errors, CASES_FILE, caseDef.id, `unknown case kind ${caseDef.kind}`);
  }
  if (!input.fixtureIds.has(caseDef.fixture)) {
    addError(errors, CASES_FILE, caseDef.id, `unknown fixture ${caseDef.fixture}`);
  }
  if (
    !Array.isArray(caseDef.interfaces) ||
    caseDef.interfaces.length === 0 ||
    caseDef.interfaces.some((item: string) => item !== "cli" && item !== "mcp")
  ) {
    addError(errors, CASES_FILE, caseDef.id, "interfaces must be a non-empty subset of cli/mcp");
  }
}

function checkMutations(caseDef: IntegrityCase, errors: MutableValidation): void {
  if (Array.isArray(caseDef.mutations)) {
    for (const mutation of caseDef.mutations) {
      checkMutation(mutation, caseDef.id, errors);
    }
    return;
  }
  addError(errors, CASES_FILE, caseDef.id, "mutations must be an array");
}

export function validateIntegrityCases(errors: MutableValidation): readonly IntegrityCase[] {
  const cases = loadIntegrityCases();
  if (!Array.isArray(cases)) {
    addError(errors, CASES_FILE, "", "cases.json must be an array");
    return [];
  }
  errors.counts["integrity_cases"] = cases.length;
  if (cases.length !== 23) {
    addError(errors, CASES_FILE, "", `expected 23 cases, found ${String(cases.length)}`);
  }
  const ids = new Set<string>();
  const definitions = loadFixtureDefinitions();
  const fixtureIds = new Set(definitions.map((fixture) => fixture.id));
  const refContext: CaseRefContext = {
    fixturesById: new Map(definitions.map((fixture) => [fixture.id, fixture])),
    corpusRuleIds: new Set(loadCorpusRules().map((rule) => rule.id)),
  };
  for (const caseDef of cases) {
    checkCaseIdentity({ caseDef, seenIds: ids, fixtureIds, errors });
    checkMutations(caseDef, errors);
    checkExpectedShape(caseDef, errors);
    checkExpectedRefs({ caseDef, definitions, errors });
    validateCaseRefs({ caseDef, errors, refContext });
    checkStandardOrRelation(caseDef, errors);
    collectProposalIdFields(caseDef, "", errors, caseDef.id);
  }
  for (let number = 1; number <= 23; number += 1) {
    const id = `INT-${String(number).padStart(2, "0")}`;
    if (!ids.has(id)) {
      addError(errors, CASES_FILE, "", `missing integrity case ${id}`);
    }
  }
  checkSpecialCases(cases, errors);
  if (!isStringArray(cases.find((caseDef) => caseDef.id === "INT-18")?.unreadable_files ?? [])) {
    addError(errors, CASES_FILE, "INT-18", "unreadable_files must be a string array");
  }
  return cases;
}
