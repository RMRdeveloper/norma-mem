import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";

import type { BinarySpec, BinaryVerifier } from "./binary.ts";
import { loadCorpusRules, loadFixtureDefinitions, loadLatencyRules, readJsonFile, versionedPath } from "./data.ts";
import { environmentError } from "./errors.ts";
import { hashTree, randomSuffix, removePath } from "./files.ts";
import type { FixtureCatalogs } from "./fixture-actions.ts";
import { cloneResolvedFixture, materializeFixture } from "./fixtures.ts";
import { caseB1 } from "./integrity-b1.ts";
import { applyMutations, findLeftovers } from "./integrity-common.ts";
import { caseConcurrent } from "./integrity-concurrency.ts";
import { executeCrashCase } from "./integrity-crash.ts";
import { caseDoubleApproval } from "./integrity-double.ts";
import { caseLockBusy } from "./integrity-lock.ts";
import { buildCaseResult, errorCaseResult, type CaseTrace } from "./integrity-result.ts";
import { executeStandardCase, executeUnrecoverableJournal } from "./integrity-standard.ts";
import type { CaseContext, ExecuteCaseInput, IntegrityBlockResult, IntegrityCaseResult } from "./integrity-types.ts";
import { executeUnreadable } from "./integrity-unreadable.ts";
import type { FixtureDefinition, IntegrityCase, ResolvedFixture } from "./types.ts";
import { defaultTmpEvalRoot } from "./workspace-guard.ts";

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

async function dispatchCase(ctx: CaseContext): Promise<void> {
  const kind = ctx.caseDef.kind;
  if (STANDARD_KINDS.has(kind)) {
    await executeStandardCase(ctx);
    return;
  }
  if (kind === "b1_same_base_updates" || kind === "b1_update_then_deprecate") {
    await caseB1(ctx, String(ctx.caseDef.decision_errors?.[0] ?? "propuesta_desactualizada"));
    return;
  }
  if (kind === "double_approval") {
    await caseDoubleApproval(ctx, String(ctx.caseDef.decision_errors?.[0] ?? "propuesta_no_pendiente"));
    return;
  }
  if (kind === "concurrent_decisions") {
    await caseConcurrent(ctx);
    return;
  }
  if (kind === "lock_busy") {
    await caseLockBusy(ctx, ctx.caseDef.decision_errors ?? ["bloqueo_ocupado", "bloqueo_ocupado"]);
    return;
  }
  if (
    kind === "crash_after_rule_check" ||
    kind === "crash_after_ledger_next_decision" ||
    kind === "crash_reject_after_ledger_check"
  ) {
    await executeCrashCase(ctx);
    return;
  }
  if (kind === "unrecoverable_journal") {
    await executeUnrecoverableJournal(ctx);
    return;
  }
  if (kind === "unreadable_rules" || kind === "unreadable_proposal") {
    await executeUnreadable(ctx, kind === "unreadable_proposal");
    return;
  }
  throw environmentError("integrity_unknown_kind", `Unknown integrity kind ${kind}`);
}

function createCloneFactory(
  runRoot: string,
  caseId: string,
  template: ResolvedFixture,
  extraClones: string[],
): (label: string) => string {
  return (label: string): string => {
    const destination = join(runRoot, `case-${caseId}-${label}-${randomSuffix()}`);
    cloneResolvedFixture(template, destination);
    extraClones.push(destination);
    return destination;
  };
}

function buildContext(
  input: ExecuteCaseInput,
  inputExtra: {
    readonly definition: FixtureDefinition;
    readonly trace: CaseTrace;
    readonly workspace: string;
    readonly makeClone: (label: string) => string;
  },
): CaseContext {
  return {
    binary: input.binary,
    verifier: input.verifier,
    workspace: inputExtra.workspace,
    template: input.template,
    definition: inputExtra.definition,
    caseDef: input.caseDef,
    refs: input.template.refs,
    runRoot: input.runRoot,
    commands: inputExtra.trace.commands,
    mcpCalls: inputExtra.trace.mcpCalls,
    assertions: inputExtra.trace.assertions,
    extra: inputExtra.trace.extra,
    makeClone: inputExtra.makeClone,
  };
}

export async function executeCase(input: ExecuteCaseInput): Promise<IntegrityCaseResult> {
  const startedAt = performance.now();
  const definition = loadFixtureDefinitions().find((candidate) => candidate.id === input.caseDef.fixture);
  if (definition === undefined) {
    throw environmentError(
      "integrity_fixture_missing",
      `Fixture ${input.caseDef.fixture} not found for ${input.caseDef.id}`,
    );
  }
  const extraClones: string[] = [];
  let primary: string | null = null;
  const trace: CaseTrace = { commands: [], mcpCalls: [], assertions: [], extra: {} };
  try {
    primary = join(input.runRoot, `case-${input.caseDef.id}-${randomSuffix()}`);
    cloneResolvedFixture(input.template, primary);
    applyMutations(primary, input.caseDef.mutations);
    const makeClone = createCloneFactory(input.runRoot, input.caseDef.id, input.template, extraClones);
    const ctx = buildContext(input, { definition, trace, workspace: primary, makeClone });
    const beforeHash = hashTree(primary).sha256;
    await dispatchCase(ctx);
    return buildCaseResult(ctx, {
      beforeHash,
      finalHash: hashTree(primary).sha256,
      leftovers: findLeftovers(primary),
      startedAt,
    });
  } catch (error) {
    return errorCaseResult({ caseDef: input.caseDef, template: input.template, startedAt, trace, primary, error });
  } finally {
    for (const clone of extraClones) {
      removePath(clone);
    }
    if (primary !== null) {
      removePath(primary);
    }
  }
}

interface BlockState {
  readonly options: {
    readonly binary: BinarySpec;
    readonly verifier: BinaryVerifier;
    readonly runId: string;
    readonly tmpRoot: string;
  };
  readonly cases: readonly IntegrityCase[];
  readonly definitions: readonly FixtureDefinition[];
  readonly catalogs: FixtureCatalogs;
  readonly runRoot: string;
  readonly templates: Map<string, ResolvedFixture>;
  readonly fixtureResolved: Record<string, unknown>[];
  readonly results: IntegrityCaseResult[];
}

async function templateFor(state: BlockState, fixtureId: string): Promise<ResolvedFixture> {
  const existing = state.templates.get(fixtureId);
  if (existing !== undefined) {
    return existing;
  }
  const definition = state.definitions.find((candidate) => candidate.id === fixtureId);
  if (definition === undefined) {
    throw environmentError("integrity_fixture_missing", `Fixture ${fixtureId} not found`);
  }
  const template = await materializeFixture({
    fixture: definition,
    catalogs: state.catalogs,
    binary: state.options.binary,
    verifier: state.options.verifier,
    runId: state.options.runId,
    purpose: "template",
    tmpRoot: state.options.tmpRoot,
  });
  state.templates.set(fixtureId, template);
  state.fixtureResolved.push({
    fixture_id: template.fixture_id,
    locale: template.locale,
    refs: template.refs,
    state: template.state,
    initial_state_sha256: template.initial_state_sha256,
    expected_root_relative: template.expected_root_relative,
  });
  return template;
}

async function runCaseList(state: BlockState, index: number): Promise<void> {
  const caseDef = state.cases[index];
  if (caseDef === undefined) {
    return;
  }
  const template = await templateFor(state, caseDef.fixture);
  const caseResult = await executeCase({
    template,
    caseDef,
    catalogs: state.catalogs,
    binary: state.options.binary,
    verifier: state.options.verifier,
    runRoot: state.runRoot,
  });
  state.results.push(caseResult);
  await runCaseList(state, index + 1);
}

export async function runIntegrityBlock(options: {
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  readonly runId: string;
  readonly tmpRoot?: string;
}): Promise<IntegrityBlockResult> {
  const started = performance.now();
  const tmpRoot = options.tmpRoot ?? defaultTmpEvalRoot();
  const runRoot = join(tmpRoot, options.runId.replaceAll(/[^A-Za-z0-9._-]+/gu, "-"));
  mkdirSync(runRoot, { recursive: true });
  const corpus = loadCorpusRules();
  const latency = loadLatencyRules();
  const state: BlockState = {
    options: { binary: options.binary, verifier: options.verifier, runId: options.runId, tmpRoot },
    cases: readJsonFile<readonly IntegrityCase[]>(versionedPath("integrity", "cases.json")),
    definitions: loadFixtureDefinitions(),
    catalogs: {
      corpusById: new Map(corpus.map((rule) => [rule.id, rule])),
      latencyById: new Map(latency.map((rule) => [rule.id, rule])),
    },
    runRoot,
    templates: new Map(),
    fixtureResolved: [],
    results: [],
  };
  try {
    await runCaseList(state, 0);
  } finally {
    for (const template of state.templates.values()) {
      removePath(template.workspace_root);
    }
    removePath(runRoot);
  }
  const failures = state.results.filter((item) => !item.pass).map((item) => item.id);
  return {
    block: "integrity",
    cases: state.results,
    fixture_resolved: state.fixtureResolved,
    gate: { pass: failures.length === 0, failures },
    counts: { cases: state.results.length, pass: state.results.length - failures.length, fail: failures.length },
    duration_ms: Math.round((performance.now() - started) * 100) / 100,
  };
}
