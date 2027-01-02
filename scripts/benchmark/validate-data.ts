import { benchmarkDataRelativePath } from "./data.ts";
import type { CorpusRule, LatencyRule } from "./types.ts";
import { validateManifestSchema, validateLexicalSpec, validateLexicalVectors } from "./validate-core.ts";
import { validateCorpusRules, validateCorpusThemesAndLabels } from "./validate-corpus.ts";
import { validateDocsAndRubrics } from "./validate-docs.ts";
import { validateFixtureDefinitions } from "./validate-fixtures.ts";
import { validateGoldenSet } from "./validate-golden.ts";
import { validateIntegrityCases } from "./validate-integrity.ts";
import { validateLatencyRules } from "./validate-latency.ts";
import { validateQueriesWithCorpus } from "./validate-queries.ts";
import { validateSeedOrder } from "./validate-seed.ts";
import { validateAgentTasks } from "./validate-tasks-agents.ts";
import { validateFluencyData } from "./validate-tasks-fluency.ts";
import { validateMcpTasks } from "./validate-tasks-mcp.ts";
import { validateProposalTasks } from "./validate-tasks-proposals.ts";
import { createValidation, addError, type MutableValidation, type ValidationIssue } from "./validation-types.ts";

export interface ValidateDataOutput {
  readonly ok: boolean;
  readonly errors: readonly ValidationIssue[];
  readonly warnings: readonly ValidationIssue[];
  readonly counts: Readonly<Record<string, number>>;
}

function runSafely(target: MutableValidation, label: string, action: () => void): void {
  try {
    action();
  } catch (error) {
    addError(target, label, "exception", error instanceof Error ? error.message : String(error));
  }
}

function sortedCounts(counts: Readonly<Record<string, number>>): Readonly<Record<string, number>> {
  return Object.fromEntries(
    Object.entries(counts).toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
  );
}

function sortedErrors(errors: readonly ValidationIssue[]): readonly ValidationIssue[] {
  return [...errors].toSorted((left, right) => {
    const leftKey = `${left.file}\u0000${left.path}\u0000${left.message}`;
    const rightKey = `${right.file}\u0000${right.path}\u0000${right.message}`;
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
  });
}

export function validateAllData(): ValidateDataOutput {
  const validation = createValidation();
  let corpus: readonly CorpusRule[] = [];
  let latency: readonly LatencyRule[] = [];
  runSafely(validation, benchmarkDataRelativePath("search", "lexical-spec.json"), () =>
    validateLexicalSpec(validation),
  );
  runSafely(validation, benchmarkDataRelativePath("search", "lexical-vectors.json"), () =>
    validateLexicalVectors(validation),
  );
  runSafely(validation, benchmarkDataRelativePath("corpus", "rules"), () => {
    corpus = validateCorpusRules(validation);
    validateSeedOrder(corpus, validation);
    validateCorpusThemesAndLabels(corpus, validation);
  });
  runSafely(validation, benchmarkDataRelativePath("search", "latency_rules.json"), () => {
    latency = validateLatencyRules(validation);
  });
  if (corpus.length > 0) {
    runSafely(validation, benchmarkDataRelativePath("search", "queries.json"), () => {
      validateQueriesWithCorpus(validation, corpus, latency);
    });
    runSafely(validation, benchmarkDataRelativePath("fixtures", "definitions.json"), () => {
      validateFixtureDefinitions(validation, corpus, latency);
    });
  }
  runSafely(validation, benchmarkDataRelativePath("integrity", "cases.json"), () => validateIntegrityCases(validation));
  runSafely(validation, benchmarkDataRelativePath("agents", "tasks.json"), () => validateAgentTasks(validation));
  runSafely(validation, benchmarkDataRelativePath("mcp", "tasks.json"), () => validateMcpTasks(validation));
  runSafely(validation, benchmarkDataRelativePath("proposals", "tasks.json"), () => validateProposalTasks(validation));
  runSafely(validation, benchmarkDataRelativePath("proposals", "golden_set.json"), () => validateGoldenSet(validation));
  runSafely(validation, benchmarkDataRelativePath("fluency", "tasks.json"), () => validateFluencyData(validation));
  runSafely(validation, benchmarkDataRelativePath("dsh"), () => validateDocsAndRubrics(validation));
  runSafely(validation, benchmarkDataRelativePath("manifest.schema.json"), () => validateManifestSchema(validation));
  return {
    ok: validation.errors.length === 0,
    errors: sortedErrors(validation.errors),
    warnings: [],
    counts: sortedCounts(validation.counts),
  };
}
