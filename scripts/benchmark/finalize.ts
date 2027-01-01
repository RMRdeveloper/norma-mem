import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { environmentError } from "./errors.ts";
import { movePath, writeTextFile } from "./files.ts";
import {
  loadFinalizeContext,
  resolveResultsInput,
  resolveRubricScoresPath,
  verifyManifestHashes,
  writeAtomicJson,
  type FinalizeDshOptions,
  type FinalizeDshResult,
  type LoadedFinalizeContext,
} from "./finalize-support.ts";
import { runManifestSchema, type RunManifest } from "./manifest-schema.ts";
import { generateReportMarkdown } from "./report.ts";
import { validateRubricScoresFile, type RubricValidationResult } from "./rubric-validation.ts";
import { archiveSanitizedTranscripts, validateTranscripts, type ArchivedTranscripts } from "./transcripts.ts";

export type { FinalizeDshOptions, FinalizeDshResult } from "./finalize-support.ts";

interface ValidatedInputs {
  readonly rubricScoresPath: string;
  readonly rubricResult: RubricValidationResult & { readonly data: NonNullable<RubricValidationResult["data"]> };
  readonly transcriptRoot: string;
}

function validateInputs(context: LoadedFinalizeContext, options: FinalizeDshOptions): ValidatedInputs {
  const rubricScoresPath = resolveRubricScoresPath(context.runDir, options.rubricScores);
  if (!existsSync(rubricScoresPath)) {
    throw environmentError("finalize_rubric_missing", `rubric_scores file not found: ${options.rubricScores}`);
  }
  const hashErrors = verifyManifestHashes(context.manifest, options.block, rubricScoresPath);
  if (hashErrors.length > 0) {
    throw environmentError("finalize_hash_mismatch", "Manifest hashes do not match current evidence", {
      errors: hashErrors,
    });
  }
  const rubricResult = validateRubricScoresFile({
    filePath: rubricScoresPath,
    runDir: context.runDir,
    runId: options.runId,
    block: options.block,
    tasks: context.taskContexts,
    repetitions: context.manifest.repetitions,
  });
  if (!rubricResult.ok || rubricResult.data === null) {
    throw environmentError("finalize_rubric_invalid", "rubric_scores.json is incomplete or invalid", {
      errors: rubricResult.errors.map((item) => `${item.path}: ${item.message}`),
    });
  }
  const transcriptValidation = validateTranscripts({
    transcriptsPath: options.transcripts,
    tasks: context.transcriptTasks,
    repetitions: context.manifest.repetitions,
  });
  if (transcriptValidation.errors.length > 0 || transcriptValidation.root === null) {
    throw environmentError("finalize_transcripts_invalid", "Transcripts are incomplete or invalid", {
      errors: transcriptValidation.errors,
    });
  }
  return {
    rubricScoresPath,
    rubricResult: { ...rubricResult, data: rubricResult.data },
    transcriptRoot: transcriptValidation.root,
  };
}

function archiveTranscripts(context: LoadedFinalizeContext, transcriptRoot: string): ArchivedTranscripts {
  return archiveSanitizedTranscripts({
    sourceRoot: transcriptRoot,
    destRoot: join(context.runDir, "transcripts"),
  });
}

function finalizeManifest(input: {
  readonly context: LoadedFinalizeContext;
  readonly archived: ArchivedTranscripts;
}): RunManifest {
  const candidate = {
    ...input.context.manifest,
    status: "completed",
    report_path: "report.md",
    result_files: ["manifest.json", "results.json", "report.md", "fixture-resolved.json", "rubric_scores.json"],
    sanitization: input.archived.report,
    rubric_scores_file: "rubric_scores.json",
    fixture_resolved: input.context.manifest.fixture_resolved ?? "fixture-resolved.json",
  };
  const parsed = runManifestSchema.safeParse(candidate);
  if (!parsed.success) {
    throw environmentError("finalize_manifest_final_invalid", "Final manifest failed schema validation", {
      issues: parsed.error.issues.map((issue) => issue.message),
    });
  }
  return parsed.data;
}

function buildResults(input: {
  readonly context: LoadedFinalizeContext;
  readonly options: FinalizeDshOptions;
  readonly validated: ValidatedInputs;
  readonly archived: ArchivedTranscripts;
}): Record<string, unknown> {
  const resultsInput = resolveResultsInput(input.options.results, input.context.runDir);
  return {
    ...resultsInput,
    block: input.options.block,
    run_id: input.options.runId,
    eval_version: "v0.1",
    evidence_eligible: input.context.manifest.evidence_eligible,
    simulated_user: input.context.manifest.simulated_user,
    gate: input.context.manifest.gate,
    counts: input.context.manifest.counts,
    limitations: input.context.manifest.limitations,
    rubric_scores_summary: input.validated.rubricResult.summary,
    rubric_scores_file: "rubric_scores.json",
    rubric_scores_sha256: input.context.manifest.rubric_scores_sha256,
    transcripts_sanitized_files: input.archived.fileCount,
  };
}

function writeFinalizeOutputs(input: {
  readonly context: LoadedFinalizeContext;
  readonly validated: ValidatedInputs;
  readonly manifest: RunManifest;
  readonly results: Readonly<Record<string, unknown>>;
}): string {
  const { context, validated, manifest, results } = input;
  if (resolve(validated.rubricScoresPath) !== resolve(join(context.runDir, "rubric_scores.json"))) {
    writeFileSync(join(context.runDir, "rubric_scores.json"), readFileSync(validated.rubricScoresPath));
  }
  writeAtomicJson(join(context.runDir, "results.json"), results);
  writeAtomicJson(join(context.runDir, "manifest.json"), manifest);
  const reportTemporary = join(context.runDir, "report.md.tmp");
  writeTextFile(reportTemporary, generateReportMarkdown({ manifest, results }));
  movePath(reportTemporary, join(context.runDir, "report.md"));
  return join(context.runDir, "report.md");
}

export function finalizeDsh(options: FinalizeDshOptions): FinalizeDshResult {
  const context = loadFinalizeContext(options);
  const validated = validateInputs(context, options);
  const archived = archiveTranscripts(context, validated.transcriptRoot);
  const manifest = finalizeManifest({ context, archived });
  const results = buildResults({ context, options, validated, archived });
  const reportPath = writeFinalizeOutputs({ context, validated, manifest, results });
  return {
    runDir: context.runDir,
    manifest,
    results,
    reportPath,
    rubricSummary: validated.rubricResult.summary,
  };
}
