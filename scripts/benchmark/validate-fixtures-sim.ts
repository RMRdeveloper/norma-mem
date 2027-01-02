import { benchmarkDataRelativePath } from "./data.ts";
import type { FixtureCatalogs } from "./fixture-actions.ts";
import { isProposalAction } from "./fixture-actions.ts";
import type { FixtureAction, FixtureDefinition } from "./types.ts";
import { addError, type MutableValidation } from "./validation-types.ts";

const FIXTURES_FILE = benchmarkDataRelativePath("fixtures", "definitions.json");
const RULE_ID_PATTERN = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u;

interface ProposalState {
  readonly ruleId: string;
  readonly kind: "create" | "update" | "deprecate";
  pending: boolean;
  decided: boolean;
}

interface Simulation {
  readonly rules: Map<string, { version: number; status: string }>;
  readonly pending: Set<string>;
  readonly proposals: Map<string, ProposalState>;
  ledger: number;
  proposalsTotal: number;
}

function checkProposalFields(input: {
  readonly fixtureId: string;
  readonly action: Extract<FixtureAction, { readonly op: "propose_create" | "propose_update" | "propose_deprecate" }>;
  readonly catalogs: FixtureCatalogs;
  readonly errors: MutableValidation;
}): string | null {
  const { action, catalogs, errors, fixtureId } = input;
  const hasCorpus = action.from_corpus !== undefined;
  const hasLatency = action.from_latency !== undefined;
  if (hasCorpus && hasLatency) {
    addError(errors, FIXTURES_FILE, fixtureId, `action ${action.ref} uses both from_corpus and from_latency`);
  }
  if (action.from_corpus !== undefined && !catalogs.corpusById.has(action.from_corpus)) {
    addError(
      errors,
      FIXTURES_FILE,
      fixtureId,
      `action ${action.ref} references unknown corpus rule ${action.from_corpus}`,
    );
  }
  if (action.from_latency !== undefined && !catalogs.latencyById.has(action.from_latency)) {
    addError(
      errors,
      FIXTURES_FILE,
      fixtureId,
      `action ${action.ref} references unknown latency rule ${action.from_latency}`,
    );
  }
  const ruleId = action.rule_id ?? action.from_corpus ?? action.from_latency;
  if (ruleId === undefined || !RULE_ID_PATTERN.test(ruleId)) {
    addError(errors, FIXTURES_FILE, fixtureId, `action ${action.ref} has invalid rule id`);
    return null;
  }
  return ruleId;
}

function simulateProposalAction(input: {
  readonly fixtureId: string;
  readonly action: Extract<FixtureAction, { readonly op: "propose_create" | "propose_update" | "propose_deprecate" }>;
  readonly simulation: Simulation;
  readonly catalogs: FixtureCatalogs;
  readonly errors: MutableValidation;
}): void {
  const { action, simulation, errors, fixtureId } = input;
  const ruleId = checkProposalFields({ fixtureId, action, catalogs: input.catalogs, errors });
  if (ruleId === null) {
    return;
  }
  const kind = action.op === "propose_create" ? "create" : action.op === "propose_update" ? "update" : "deprecate";
  if (action.op === "propose_create" && simulation.rules.has(ruleId)) {
    addError(errors, FIXTURES_FILE, fixtureId, `action ${action.ref} creates existing rule ${ruleId}`);
  }
  if (action.op !== "propose_create") {
    const target = simulation.rules.get(ruleId);
    if (target === undefined || target.status !== "active") {
      addError(errors, FIXTURES_FILE, fixtureId, `action ${action.ref} targets non-active rule ${ruleId}`);
    }
  }
  if (simulation.proposals.has(action.ref)) {
    addError(errors, FIXTURES_FILE, fixtureId, `duplicate proposal ref ${action.ref}`);
  }
  simulation.proposals.set(action.ref, { ruleId, kind, pending: true, decided: false });
  simulation.pending.add(action.ref);
  simulation.proposalsTotal += 1;
}

function simulateDecision(input: {
  readonly fixtureId: string;
  readonly action: Extract<FixtureAction, { readonly op: "approve" | "reject" }>;
  readonly simulation: Simulation;
  readonly errors: MutableValidation;
}): void {
  const { action, simulation, errors, fixtureId } = input;
  const proposal = simulation.proposals.get(action.ref);
  if (proposal === undefined || proposal.decided) {
    addError(errors, FIXTURES_FILE, fixtureId, `decision ${action.ref} references unknown or decided proposal ref`);
    return;
  }
  proposal.decided = true;
  proposal.pending = false;
  simulation.pending.delete(action.ref);
  simulation.ledger += 1;
  if (action.op === "reject") {
    return;
  }
  const current = simulation.rules.get(proposal.ruleId);
  if (proposal.kind === "create") {
    simulation.rules.set(proposal.ruleId, { version: 1, status: "active" });
    return;
  }
  if (current === undefined) {
    addError(errors, FIXTURES_FILE, fixtureId, `approve ${action.ref} targets missing rule ${proposal.ruleId}`);
    return;
  }
  simulation.rules.set(proposal.ruleId, {
    version: current.version + 1,
    status: proposal.kind === "deprecate" ? "deprecated" : "active",
  });
}

function applyFixtureMutations(input: {
  readonly fixture: FixtureDefinition;
  readonly simulation: Simulation;
  readonly errors: MutableValidation;
}): boolean {
  let altered = false;
  for (const mutation of input.fixture.mutations ?? []) {
    if (mutation.op !== "append_rule_text") {
      addError(
        input.errors,
        FIXTURES_FILE,
        input.fixture.id,
        `unsupported fixture mutation ${String((mutation as { op?: unknown }).op)}`,
      );
      continue;
    }
    if (!input.simulation.rules.has(mutation.rule_id)) {
      addError(
        input.errors,
        FIXTURES_FILE,
        input.fixture.id,
        `fixture mutation targets missing rule ${mutation.rule_id}`,
      );
    }
    altered = true;
  }
  return altered;
}

function checkExpectedFlags(input: {
  readonly fixture: FixtureDefinition;
  readonly altered: boolean;
  readonly errors: MutableValidation;
}): void {
  const { fixture, altered, errors } = input;
  if (!fixture.initialized) {
    return;
  }
  const expected = fixture.expected;
  if (typeof expected.check_ok !== "boolean") {
    addError(errors, FIXTURES_FILE, fixture.id, "initialized fixture requires boolean expected.check_ok");
  }
  if (altered) {
    if (expected.check_ok !== false || !(expected.check_errors ?? []).includes("regla_alterada")) {
      addError(errors, FIXTURES_FILE, fixture.id, "fixture with altered rule must expect regla_alterada");
    }
  } else if ((expected.check_errors ?? []).length > 0) {
    addError(errors, FIXTURES_FILE, fixture.id, "fixture without mutations must not expect check errors");
  }
}

function checkUninitialized(input: {
  readonly fixture: FixtureDefinition;
  readonly simulation: Simulation;
  readonly errors: MutableValidation;
}): void {
  const { fixture, simulation, errors } = input;
  if (fixture.initialized) {
    return;
  }
  if (fixture.actions.length > 0 || simulation.proposalsTotal > 0) {
    addError(errors, FIXTURES_FILE, fixture.id, "uninitialized fixture must have no actions or proposals");
  }
  if (
    fixture.expected.check_ok !== null ||
    fixture.expected.rules.length > 0 ||
    fixture.expected.ledger_entries !== 0
  ) {
    addError(errors, FIXTURES_FILE, fixture.id, "uninitialized fixture expects null check and empty state");
  }
}

function checkExpectedState(input: {
  readonly fixture: FixtureDefinition;
  readonly simulation: Simulation;
  readonly altered: boolean;
  readonly errors: MutableValidation;
}): void {
  const { fixture, simulation, errors } = input;
  const expected = fixture.expected;
  const expectedRules = [...simulation.rules.entries()]
    .map(([id, value]) => `${id}@${String(value.version)}:${value.status}`)
    .toSorted();
  if (JSON.stringify([...expected.rules].toSorted()) !== JSON.stringify(expectedRules)) {
    addError(
      errors,
      FIXTURES_FILE,
      fixture.id,
      `expected.rules does not match simulated actions (${expectedRules.join(",")})`,
    );
  }
  if (JSON.stringify([...expected.pending_refs].toSorted()) !== JSON.stringify([...simulation.pending].toSorted())) {
    addError(errors, FIXTURES_FILE, fixture.id, "expected.pending_refs does not match simulated pending proposals");
  }
  if (expected.proposals_total !== simulation.proposalsTotal) {
    addError(errors, FIXTURES_FILE, fixture.id, "expected.proposals_total does not match actions");
  }
  if (expected.ledger_entries !== simulation.ledger) {
    addError(errors, FIXTURES_FILE, fixture.id, "expected.ledger_entries does not match decisions");
  }
  const expectedSeq = Array.from({ length: simulation.ledger }, (_value, index) => index + 1);
  if (expected.ledger_seq !== undefined && JSON.stringify(expected.ledger_seq) !== JSON.stringify(expectedSeq)) {
    addError(errors, FIXTURES_FILE, fixture.id, "expected.ledger_seq does not match decision sequence");
  }
  checkUninitialized({ fixture, simulation, errors });
  checkExpectedFlags({ fixture, altered: input.altered, errors });
}

export function validateFixtureSimulation(input: {
  readonly fixture: FixtureDefinition;
  readonly catalogs: FixtureCatalogs;
  readonly errors: MutableValidation;
}): void {
  const { fixture, catalogs, errors } = input;
  const simulation: Simulation = {
    rules: new Map(),
    pending: new Set(),
    proposals: new Map(),
    ledger: 0,
    proposalsTotal: 0,
  };
  for (const action of fixture.actions) {
    if (isProposalAction(action)) {
      simulateProposalAction({ fixtureId: fixture.id, action, simulation, catalogs, errors });
    } else {
      simulateDecision({ fixtureId: fixture.id, action, simulation, errors });
    }
  }
  const altered = applyFixtureMutations({ fixture, simulation, errors });
  checkExpectedState({ fixture, simulation, altered, errors });
}
