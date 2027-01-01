import { environmentError } from "./errors.ts";
import { actionRuleId, isProposalAction, type FixtureCatalogs } from "./fixture-actions.ts";
import type { FixtureDefinition } from "./types.ts";

interface BaseRuleSets {
  readonly corpus: readonly string[];
  readonly latency: readonly string[];
}

function collectBaseRuleSets(fixture: FixtureDefinition): BaseRuleSets {
  const created = new Map<string, { readonly op: string; readonly ruleId: string | undefined }>();
  for (const action of fixture.actions) {
    if (isProposalAction(action)) {
      created.set(action.ref, { op: action.op, ruleId: actionRuleId(action) });
    }
  }
  const approved = new Set<string>();
  for (const action of fixture.actions) {
    const isApprovedCreate = action.op === "approve" && created.get(action.ref)?.op === "propose_create";
    if (isApprovedCreate) {
      approved.add(action.ref);
    }
  }
  const corpus: string[] = [];
  const latency: string[] = [];
  for (const ref of approved) {
    const ruleId = created.get(ref)?.ruleId ?? "";
    if (ruleId.startsWith("REG-LAT-")) {
      latency.push(ruleId);
    } else {
      corpus.push(ruleId);
    }
  }
  return { corpus: corpus.toSorted(), latency: latency.toSorted() };
}

function expectedCorpusIds(fixture: FixtureDefinition, catalogs: FixtureCatalogs): readonly string[] {
  return fixture.corpus_ids === "corpus-full"
    ? [...catalogs.corpusById.keys()].toSorted()
    : [...fixture.corpus_ids].toSorted();
}

function expectedLatencyIds(fixture: FixtureDefinition, catalogs: FixtureCatalogs): readonly string[] {
  return fixture.latency_ids === "all"
    ? [...catalogs.latencyById.keys()].toSorted()
    : [...(fixture.latency_ids ?? [])].toSorted();
}

export function validateFixtureDeclaration(fixture: FixtureDefinition, catalogs: FixtureCatalogs): readonly string[] {
  const problems: string[] = [];
  const bases = collectBaseRuleSets(fixture);
  if (JSON.stringify(bases.corpus) !== JSON.stringify(expectedCorpusIds(fixture, catalogs))) {
    problems.push("corpus_ids does not match approved corpus creates");
  }
  if (JSON.stringify(bases.latency) !== JSON.stringify(expectedLatencyIds(fixture, catalogs))) {
    problems.push("latency_ids does not match approved latency creates");
  }
  return problems;
}

export function assertFixtureDeclaration(fixture: FixtureDefinition, catalogs: FixtureCatalogs): void {
  const problems = validateFixtureDeclaration(fixture, catalogs);
  if (problems.length > 0) {
    throw environmentError("fixture_declaration_mismatch", `Fixture ${fixture.id}: ${problems.join("; ")}`, {
      fixture: fixture.id,
      problems,
    });
  }
}
