import { benchmarkDataRelativePath, loadCorpusRules, loadFixtureDefinitions, loadLatencyRules } from "./data.ts";
import { isProposalAction } from "./fixture-actions.ts";
import type { FixtureCatalogs } from "./fixture-actions.ts";
import { validateFixtureDeclaration } from "./fixture-declaration.ts";
import type { CorpusRule, FixtureDefinition, LatencyRule } from "./types.ts";
import { validateFixtureSimulation } from "./validate-fixtures-sim.ts";
import { addError, containsProposalIdLiteral, isStringArray, type MutableValidation } from "./validation-types.ts";

const FIXTURES_FILE = benchmarkDataRelativePath("fixtures", "definitions.json");

export function fixtureActionRefs(fixture: FixtureDefinition): ReadonlySet<string> {
  return new Set(fixture.actions.filter((action) => isProposalAction(action)).map((action) => action.ref));
}

export function fixtureRuleIds(fixture: FixtureDefinition): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const action of fixture.actions) {
    if (isProposalAction(action)) {
      const ruleId = action.rule_id ?? action.from_corpus ?? action.from_latency;
      if (ruleId !== undefined) {
        ids.add(ruleId);
      }
    }
  }
  return ids;
}

function checkLayout(fixture: FixtureDefinition, errors: MutableValidation): void {
  if (fixture.layout === undefined) {
    return;
  }
  if (fixture.layout.kind !== "multi-repo" || fixture.layout.children.length === 0) {
    addError(errors, FIXTURES_FILE, fixture.id, "invalid multi-repo layout");
  }
  if (new Set(fixture.layout.children).size !== fixture.layout.children.length) {
    addError(errors, FIXTURES_FILE, fixture.id, "layout children must be unique");
  }
  if (fixture.layout.children.some((child) => child.trim() === "" || /[\\/]|\.\./u.test(child))) {
    addError(errors, FIXTURES_FILE, fixture.id, "layout children must be safe relative names");
  }
}

function checkCorpusLatencyIds(fixture: FixtureDefinition, catalogs: FixtureCatalogs, errors: MutableValidation): void {
  if (fixture.corpus_ids !== "corpus-full") {
    if (isStringArray(fixture.corpus_ids)) {
      for (const id of fixture.corpus_ids) {
        if (!catalogs.corpusById.has(id)) {
          addError(errors, FIXTURES_FILE, fixture.id, `unknown corpus_ids entry ${id}`);
        }
      }
    } else {
      addError(errors, FIXTURES_FILE, fixture.id, "corpus_ids must be corpus-full or an array");
    }
  }
  if (fixture.latency_ids === undefined || fixture.latency_ids === "all") {
    return;
  }
  if (isStringArray(fixture.latency_ids)) {
    for (const id of fixture.latency_ids) {
      if (!catalogs.latencyById.has(id)) {
        addError(errors, FIXTURES_FILE, fixture.id, `unknown latency_ids entry ${id}`);
      }
    }
    return;
  }
  addError(errors, FIXTURES_FILE, fixture.id, "latency_ids must be all or an array");
}

function checkMeta(fixture: FixtureDefinition, catalogs: FixtureCatalogs, errors: MutableValidation): void {
  if (fixture.id.trim() === "" || fixture.description.trim() === "") {
    addError(errors, FIXTURES_FILE, fixture.id, "id and description are required");
  }
  if (fixture.locale !== "es" && fixture.locale !== "en-US") {
    addError(errors, FIXTURES_FILE, fixture.id, "invalid locale");
  }
  checkLayout(fixture, errors);
  checkCorpusLatencyIds(fixture, catalogs, errors);
  if (containsProposalIdLiteral(JSON.stringify(fixture))) {
    addError(errors, FIXTURES_FILE, fixture.id, "fixtures must use logical refs and no literal P-XXXX ids");
  }
}

export function validateFixtureDefinitions(
  errors: MutableValidation,
  corpusArg?: readonly CorpusRule[],
  latencyArg?: readonly LatencyRule[],
): readonly FixtureDefinition[] {
  const definitions = loadFixtureDefinitions();
  if (!Array.isArray(definitions)) {
    addError(errors, FIXTURES_FILE, "", "definitions.json must be an array");
    return [];
  }
  const corpus = corpusArg ?? loadCorpusRules();
  const latency = latencyArg ?? loadLatencyRules();
  const catalogs: FixtureCatalogs = {
    corpusById: new Map(corpus.map((rule) => [rule.id, rule])),
    latencyById: new Map(latency.map((rule) => [rule.id, rule])),
  };
  errors.counts["fixtures"] = definitions.length;
  const ids = new Set<string>();
  for (const fixture of definitions) {
    if (ids.has(fixture.id)) {
      addError(errors, FIXTURES_FILE, fixture.id, "duplicate fixture id");
    }
    ids.add(fixture.id);
    checkMeta(fixture, catalogs, errors);
    for (const problem of validateFixtureDeclaration(fixture, catalogs)) {
      addError(errors, FIXTURES_FILE, fixture.id, problem);
    }
    validateFixtureSimulation({ fixture, catalogs, errors });
  }
  return definitions;
}
