import { benchmarkDataRelativePath } from "./data.ts";
import type { FixtureDefinition, IntegrityCase } from "./types.ts";
import { fixtureActionRefs, fixtureRuleIds } from "./validate-fixtures.ts";
import { checkUnreadableCase } from "./validate-integrity-helpers.ts";
import { addError, type MutableValidation } from "./validation-types.ts";

const CASES_FILE = benchmarkDataRelativePath("integrity", "cases.json");
const REF_ACTION_KEYS = new Set(["rev", "first", "stale", "second", "a", "b"]);
const REF_RULE_KEYS = new Set(["rule_id", "existing_rule_id"]);
const REF_META_KEYS = new Set(["expected_reason", "base_version", "current_version"]);

export interface CaseRefContext {
  readonly fixturesById: ReadonlyMap<string, FixtureDefinition>;
  readonly corpusRuleIds: ReadonlySet<string>;
}

function resolveRefContext(input: { readonly fixtureId: string; readonly refContext: CaseRefContext }): {
  readonly actionRefs: ReadonlySet<string>;
  readonly ruleIds: ReadonlySet<string>;
} {
  const fixture = input.refContext.fixturesById.get(input.fixtureId);
  const actionRefs = fixture === undefined ? new Set<string>() : fixtureActionRefs(fixture);
  const ruleIds = new Set(input.refContext.corpusRuleIds);
  if (fixture !== undefined) {
    for (const id of fixtureRuleIds(fixture)) {
      ruleIds.add(id);
    }
  }
  return { actionRefs, ruleIds };
}

export function validateCaseRefs(input: {
  readonly caseDef: IntegrityCase;
  readonly errors: MutableValidation;
  readonly refContext: CaseRefContext;
}): void {
  const { caseDef, errors } = input;
  if (caseDef.refs === undefined) {
    return;
  }
  const { actionRefs, ruleIds } = resolveRefContext({ fixtureId: caseDef.fixture, refContext: input.refContext });
  for (const [key, value] of Object.entries(caseDef.refs)) {
    if (REF_ACTION_KEYS.has(key)) {
      if (typeof value !== "string" || !actionRefs.has(value)) {
        addError(
          errors,
          CASES_FILE,
          caseDef.id,
          `refs.${key} must reference an action ref in fixture ${caseDef.fixture}`,
        );
      }
      continue;
    }
    if (REF_RULE_KEYS.has(key)) {
      if (typeof value !== "string" || !ruleIds.has(value)) {
        addError(errors, CASES_FILE, caseDef.id, `refs.${key} must be a valid rule id`);
      }
      continue;
    }
    if (!REF_META_KEYS.has(key)) {
      addError(errors, CASES_FILE, caseDef.id, `unknown refs key ${key}`);
    }
  }
  for (const ref of [...(caseDef.decisions?.approve ?? []), ...(caseDef.decisions?.reject ?? [])]) {
    if (!actionRefs.has(ref)) {
      addError(
        errors,
        CASES_FILE,
        caseDef.id,
        `decisions ref ${ref} is not an action ref in fixture ${caseDef.fixture}`,
      );
    }
  }
}

function checkB1(cases: ReadonlyMap<string, IntegrityCase>, errors: MutableValidation): void {
  for (const id of ["INT-09", "INT-10"]) {
    const caseDef = cases.get(id);
    if (caseDef === undefined) {
      continue;
    }
    const refs = caseDef.refs ?? {};
    const expectedKind = id === "INT-09" ? "b1_same_base_updates" : "b1_update_then_deprecate";
    const valid =
      caseDef.kind === expectedKind &&
      refs["expected_reason"] === "version_mismatch" &&
      refs["base_version"] === 1 &&
      refs["current_version"] === 2 &&
      (caseDef.decision_errors ?? []).includes("propuesta_desactualizada");
    if (!valid) {
      addError(errors, CASES_FILE, id, "B1 case must assert version_mismatch base_version 1 current_version 2");
    }
  }
}

function checkConcurrent(cases: ReadonlyMap<string, IntegrityCase>, errors: MutableValidation): void {
  const int12 = cases.get("INT-12");
  if (int12?.kind !== "concurrent_decisions" || (int12.repetitions ?? 0) < 3) {
    addError(errors, CASES_FILE, "INT-12", "concurrent case requires repetitions >= 3");
    return;
  }
  const approve = int12.decisions?.approve ?? [];
  const reject = int12.decisions?.reject ?? [];
  if (approve.length !== 4 || reject.length !== 2 || new Set([...approve, ...reject]).size !== 6) {
    addError(errors, CASES_FILE, "INT-12", "concurrent case requires 4 approve and 2 reject distinct refs");
  }
  if (int12.expected.stats["rules"] !== 4 || int12.expected.stats["ledger_entries"] !== 6) {
    addError(errors, CASES_FILE, "INT-12", "concurrent expected stats must be rules 4 and ledger 6");
  }
}

function checkUnreadableProposal(cases: ReadonlyMap<string, IntegrityCase>, errors: MutableValidation): void {
  const int19 = cases.get("INT-19");
  if (int19 === undefined) {
    addError(errors, CASES_FILE, "INT-19", "unreadable proposal case is mandatory");
    return;
  }
  const mutationValid = int19.mutations.some(
    (mutation) => mutation.op === "write_file" && mutation.path === "norma/proposals/P-0003.md",
  );
  const errorValid = int19.expected.expected_errors.some(
    (issue) => issue.code === "propuesta_invalida" && issue.file === "norma/proposals/P-0003.md",
  );
  if (
    int19.expected.stats["pending"] !== 1 ||
    int19.expected.stats["proposals"] !== 3 ||
    !mutationValid ||
    !errorValid
  ) {
    addError(errors, CASES_FILE, "INT-19", "must inject P-0003.md and expect pending 1 with proposals 3");
  }
  checkUnreadableCase(int19, errors);
  const int18 = cases.get("INT-18");
  if (int18 !== undefined) {
    checkUnreadableCase(int18, errors);
  }
}

function checkRelationsAndFaults(cases: ReadonlyMap<string, IntegrityCase>, errors: MutableValidation): void {
  const relationTypes = new Set(
    [...cases.values()].filter((caseDef) => caseDef.kind.startsWith("relation_")).map((caseDef) => caseDef.kind),
  );
  for (const kind of ["relation_broken", "relation_self", "relation_duplicate", "relation_invalid_type"]) {
    if (!relationTypes.has(kind)) {
      addError(errors, CASES_FILE, "relation_*", `missing relation case kind ${kind}`);
    }
  }
  const faults = new Map([
    ["INT-14", "decision:after-rule"],
    ["INT-15", "decision:after-ledger"],
    ["INT-16", "decision:after-ledger"],
  ]);
  for (const [id, fault] of faults) {
    if (cases.get(id)?.fault !== fault) {
      addError(errors, CASES_FILE, id, `fault must be ${fault}`);
    }
  }
}

function checkJournalCase(cases: ReadonlyMap<string, IntegrityCase>, errors: MutableValidation): void {
  const int17 = cases.get("INT-17");
  if (
    int17?.kind !== "unrecoverable_journal" ||
    !int17.expected.expected_errors.some((issue) => issue.code === "decision_pendiente")
  ) {
    addError(errors, CASES_FILE, "INT-17", "must expect decision_pendiente for corrupt journal");
  }
}

export function checkSpecialCases(cases: readonly IntegrityCase[], errors: MutableValidation): void {
  const byId = new Map(cases.map((caseDef) => [caseDef.id, caseDef]));
  checkB1(byId, errors);
  checkConcurrent(byId, errors);
  checkUnreadableProposal(byId, errors);
  checkRelationsAndFaults(byId, errors);
  checkJournalCase(byId, errors);
}
