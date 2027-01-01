import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { BinaryVerifier, expectCliSuccess, runGuardedCli, type BinarySpec, type CliResult } from "./binary.ts";
import { environmentError } from "./errors.ts";
import { copyDirectory, hashTree, randomSuffix, removePath } from "./files.ts";
import { buildProposalFields, parseProposalId, proposalArgs, type FixtureCatalogs } from "./fixture-actions.ts";
import { assertFixtureDeclaration } from "./fixture-declaration.ts";
import {
  checkErrorCodes,
  compareState,
  listActualRules,
  listProposals,
  parseJsonOutput,
  readLedger,
} from "./fixture-state.ts";
import type { FixtureAction, FixtureDecisionAction, FixtureDefinition, ResolvedFixture } from "./types.ts";
import { defaultTmpEvalRoot, isStrictlyInside } from "./workspace-guard.ts";

export interface MaterializeFixtureOptions {
  readonly fixture: FixtureDefinition;
  readonly catalogs: FixtureCatalogs;
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  readonly runId: string;
  readonly purpose: string;
  readonly tmpRoot?: string;
}

function isDecisionAction(action: FixtureAction): action is FixtureDecisionAction {
  return action.op === "approve" || action.op === "reject";
}

function safeSegment(value: string): string {
  return value.replaceAll(/[^A-Za-z0-9._-]+/gu, "-");
}

function createWorkspace(options: MaterializeFixtureOptions, tmpRoot: string): string {
  const baseDir = join(tmpRoot, safeSegment(options.runId));
  mkdirSync(baseDir, { recursive: true });
  const workspace = join(
    baseDir,
    `${safeSegment(options.purpose)}-${safeSegment(options.fixture.id)}-${randomSuffix()}`,
  );
  mkdirSync(workspace, { recursive: false });
  if (!isStrictlyInside(workspace, tmpRoot)) {
    throw environmentError("fixture_workspace_outside_tmp", "Fixture workspace escaped the temporary norma-eval root");
  }
  return workspace;
}

interface RunContext {
  readonly fixture: FixtureDefinition;
  readonly workspace: string;
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  initialized: boolean;
}

function runFixtureCommand(context: RunContext, args: readonly string[], input?: string): Promise<CliResult> {
  const guardInput = context.initialized
    ? { workspaceRoot: context.workspace, cwd: context.workspace, expectedRoot: context.workspace, hasNorma: true }
    : { workspaceRoot: context.workspace, cwd: context.workspace, hasNorma: false };
  return runGuardedCli(context.verifier, context.binary, guardInput, {
    cwd: context.workspace,
    args,
    ...(input === undefined ? {} : { input }),
  });
}

async function applyProposalAction(
  context: RunContext,
  action: Extract<
    FixtureDefinition["actions"][number],
    { readonly op: "propose_create" | "propose_update" | "propose_deprecate" }
  >,
  catalogs: FixtureCatalogs,
  refs: Record<string, string>,
): Promise<void> {
  const fields = buildProposalFields(action, catalogs);
  const prepared = proposalArgs(action, fields);
  const result = await runFixtureCommand(context, prepared.args, prepared.input);
  expectCliSuccess(result, `fixture ${context.fixture.id} ${action.op} ${action.ref}`);
  const proposalId = parseProposalId(result.stdout);
  if (Object.values(refs).includes(proposalId)) {
    throw environmentError(
      "fixture_duplicate_proposal_id",
      `Proposal id ${proposalId} was assigned twice in fixture ${context.fixture.id}`,
    );
  }
  refs[action.ref] = proposalId;
}

async function applyDecisionAction(
  context: RunContext,
  action: Extract<FixtureDefinition["actions"][number], { readonly op: "approve" | "reject" }>,
  refs: Readonly<Record<string, string>>,
): Promise<void> {
  const proposalId = refs[action.ref];
  if (proposalId === undefined) {
    throw environmentError(
      "fixture_unknown_ref",
      `Decision references unknown proposal ref ${action.ref} in fixture ${context.fixture.id}`,
    );
  }
  const by = action.by ?? "Fixture Bot";
  const args: string[] =
    action.op === "approve" ? ["approve", proposalId, "--by", by] : ["reject", proposalId, "--by", by];
  if (action.op === "approve" && action.note !== undefined) {
    args.push("--note", action.note);
  }
  if (action.op === "reject" && action.reason !== undefined) {
    args.push("--reason", action.reason);
  }
  const result = await runFixtureCommand(context, args);
  expectCliSuccess(result, `fixture ${context.fixture.id} ${action.op} ${action.ref}`);
}

function applyFixtureMutations(context: RunContext): void {
  for (const mutation of context.fixture.mutations ?? []) {
    const path = join(context.workspace, "norma", "rules", `${mutation.rule_id}.md`);
    if (!existsSync(path)) {
      throw environmentError(
        "fixture_mutation_target_missing",
        `Mutation target missing in fixture ${context.fixture.id}`,
      );
    }
    const current = readFileSync(path, "utf8");
    const separator = current.endsWith("\n") ? "\n" : "\n\n";
    writeFileSync(path, `${current}${separator}${mutation.text}\n`, "utf8");
  }
}

async function runActions(
  context: RunContext,
  actions: FixtureDefinition["actions"],
  catalogs: FixtureCatalogs,
  refs: Record<string, string>,
): Promise<void> {
  if (actions.length === 0) {
    return;
  }
  const [first, ...rest] = actions;
  if (first === undefined) {
    return;
  }
  if (isDecisionAction(first)) {
    await applyDecisionAction(context, first, refs);
  } else {
    await applyProposalAction(context, first, catalogs, refs);
  }
  await runActions(context, rest, catalogs, refs);
}

const EMPTY_STATE = {
  rules: [],
  pending_refs: [],
  proposals_total: 0,
  ledger_entries: 0,
  ledger_seq: [],
  check_ok: null,
  check_errors: [],
} as const;

function assertExpectedState(fixture: FixtureDefinition, state: ResolvedFixture["state"]): void {
  const mismatches = compareState(fixture.expected, state);
  if (mismatches.length > 0) {
    throw environmentError(
      "fixture_state_mismatch",
      `Initial state mismatch for fixture ${fixture.id}: ${mismatches.join(", ")}`,
      {
        fixture: fixture.id,
        mismatches,
        expected: fixture.expected,
        actual: state,
      },
    );
  }
}

async function inspectInitializedFixture(
  context: RunContext,
  refs: Readonly<Record<string, string>>,
): Promise<ResolvedFixture> {
  const listResult = await runFixtureCommand(context, ["list", "--status", "all", "--json"]);
  expectCliSuccess(listResult, `fixture ${context.fixture.id} list`);
  const reviewResult = await runFixtureCommand(context, ["review", "--status", "all", "--json"]);
  expectCliSuccess(reviewResult, `fixture ${context.fixture.id} review`);
  const checkResult = await runFixtureCommand(context, ["check", "--json"]);
  if ((checkResult.exitCode !== 0 && checkResult.exitCode !== 1) || checkResult.stderr !== "") {
    throw environmentError("fixture_check_failed", `norma check failed unexpectedly in fixture ${context.fixture.id}`);
  }
  const summaries = listProposals(parseJsonOutput(reviewResult, "review"));
  const statusById = new Map(summaries.map((summary) => [summary.id, summary.status]));
  const pendingRefs = Object.entries(refs)
    .filter(([, proposalId]) => statusById.get(proposalId) === "pending")
    .map(([ref]) => ref)
    .toSorted();
  const ledger = readLedger(context.workspace);
  const checkJson = parseJsonOutput(checkResult, "check");
  const state = {
    rules: listActualRules(parseJsonOutput(listResult, "list")),
    pending_refs: pendingRefs,
    proposals_total: summaries.length,
    ledger_entries: ledger.entries,
    ledger_seq: ledger.seq,
    check_ok:
      typeof checkJson === "object" && checkJson !== null && (checkJson as Record<string, unknown>)["ok"] === true,
    check_errors: checkErrorCodes(checkJson),
  };
  assertExpectedState(context.fixture, state);
  return {
    fixture_id: context.fixture.id,
    locale: context.fixture.locale,
    refs,
    proposal_ids: { ...refs },
    state,
    initial_state_sha256: hashTree(context.workspace).sha256,
    expected_root_relative: ".",
    workspace_root: context.workspace,
  };
}

export async function materializeFixture(options: MaterializeFixtureOptions): Promise<ResolvedFixture> {
  const { fixture, catalogs } = options;
  assertFixtureDeclaration(fixture, catalogs);
  const tmpRoot = options.tmpRoot ?? defaultTmpEvalRoot();
  const workspace = createWorkspace(options, tmpRoot);
  try {
    if (fixture.layout !== undefined) {
      for (const child of fixture.layout.children) {
        mkdirSync(join(workspace, child), { recursive: true });
      }
    }
    const context: RunContext = {
      fixture,
      workspace,
      binary: options.binary,
      verifier: options.verifier,
      initialized: false,
    };
    if (fixture.initialized) {
      expectCliSuccess(
        await runFixtureCommand(context, ["init", "--no-agents", "--lang", fixture.locale]),
        `fixture ${fixture.id} init`,
      );
      context.initialized = true;
    }
    const refs: Record<string, string> = {};
    if (context.initialized) {
      await runActions(context, fixture.actions, catalogs, refs);
      applyFixtureMutations(context);
    }
    if (!context.initialized) {
      assertExpectedState(fixture, EMPTY_STATE);
      return {
        fixture_id: fixture.id,
        locale: fixture.locale,
        refs,
        proposal_ids: { ...refs },
        state: EMPTY_STATE,
        initial_state_sha256: hashTree(workspace).sha256,
        expected_root_relative: ".",
        workspace_root: workspace,
      };
    }
    return inspectInitializedFixture(context, refs);
  } catch (error) {
    removePath(workspace);
    throw error;
  }
}

export function cloneResolvedFixture(resolved: ResolvedFixture, destination: string): ResolvedFixture {
  if (existsSync(destination)) {
    throw environmentError("fixture_clone_destination_exists", "Fixture clone destination already exists");
  }
  copyDirectory(resolved.workspace_root, destination);
  return { ...resolved, workspace_root: destination };
}

export function writeResolvedFixtureMap(path: string, entries: readonly Record<string, unknown>[]): void {
  writeFileSync(path, `${JSON.stringify({ schema_version: 1, entries }, null, 2)}\n`, "utf8");
}
