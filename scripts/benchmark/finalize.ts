import { existsSync } from "node:fs";
import { join } from "node:path";

import { BENCHMARK_VERSION } from "./data.ts";
import { environmentError } from "./errors.ts";
import { movePath, writeTextFile } from "./files.ts";
import {
  cleanupStagedRubric,
  persistPreparedRubric,
  rubricArtifactPath,
  stageRubricScores,
  type PreparedRubricArtifact,
} from "./finalize-rubric.ts";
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
import { verifySnapshotBinding } from "./finalize-traceability.ts";
import {
  checkSurveyRubricReferences,
  SURVEY_COMFORT_GATE_MIN,
  validateFluencySurveys,
  type FluencySurveyValidation,
} from "./fluency-survey.ts";
import { hashMapsEqual } from "./hash-map.ts";
import { runManifestSchema, type RunManifest } from "./manifest-schema.ts";
import { generateReportMarkdown } from "./report.ts";
import { validateRubricScoresFile, type RubricValidationResult } from "./rubric-validation.ts";
import { archiveSanitizedTranscripts, validateTranscripts, type ArchivedTranscripts } from "./transcripts.ts";
import type { DshBlock } from "./types.ts";

export type { FinalizeDshOptions, FinalizeDshResult } from "./finalize-support.ts";

const ARCHIVED_TRANSCRIPTS_DIR = "transcripts";

interface ValidatedInputs {
  readonly rubricScoresPath: string;
  readonly rubricResult: RubricValidationResult & { readonly data: NonNullable<RubricValidationResult["data"]> };
  readonly transcriptRoot: string;
  readonly surveyResult: FluencySurveyValidation | null;
}

interface ArchivedEvidenceBinding {
  readonly rubricScoresSha256: string;
  readonly evidenceRewrites: number;
}

function validateFinalizeTranscripts(context: LoadedFinalizeContext, options: FinalizeDshOptions): string {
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
  return transcriptValidation.root;
}

function validateSurveyArtifacts(context: LoadedFinalizeContext, block: DshBlock): FluencySurveyValidation | null {
  if (block !== "fluency") {
    return null;
  }
  const surveyResult = validateFluencySurveys(context.runDir);
  if (!surveyResult.ok) {
    throw environmentError("finalize_fluency_survey_invalid", "Fluency survey artifacts are missing or invalid", {
      errors: surveyResult.errors,
    });
  }
  if (
    context.manifest.survey_sha256 !== undefined &&
    !hashMapsEqual(context.manifest.survey_sha256, surveyResult.hashes)
  ) {
    throw environmentError("finalize_fluency_survey_invalid", "survey_sha256 does not match survey artifacts", {
      errors: ["manifest survey_sha256 does not match surveys/<variant>/survey.json"],
    });
  }
  return surveyResult;
}

function validateRubricScores(input: {
  readonly context: LoadedFinalizeContext;
  readonly options: FinalizeDshOptions;
  readonly rubricScoresPath: string;
  readonly transcriptRoot: string;
}): ValidatedInputs["rubricResult"] {
  const { context, options, rubricScoresPath, transcriptRoot } = input;
  const rubricResult = validateRubricScoresFile({
    filePath: rubricScoresPath,
    runDir: context.runDir,
    runId: options.runId,
    block: options.block,
    tasks: context.taskContexts,
    repetitions: context.manifest.repetitions,
    transcriptRoot,
  });
  if (!rubricResult.ok || rubricResult.data === null) {
    throw environmentError("finalize_rubric_invalid", "rubric_scores.json is incomplete or invalid", {
      errors: rubricResult.errors.map((item) => `${item.path}: ${item.message}`),
    });
  }
  return { ...rubricResult, data: rubricResult.data };
}

function validateSurveyRubricReferences(input: {
  readonly block: DshBlock;
  readonly rubricResult: ValidatedInputs["rubricResult"];
  readonly surveyResult: FluencySurveyValidation | null;
}): void {
  if (input.block !== "fluency" || input.surveyResult === null) {
    return;
  }
  const referenceErrors = checkSurveyRubricReferences({
    scores: input.rubricResult.data.scores,
    survey: input.surveyResult,
  });
  if (referenceErrors.length > 0) {
    throw environmentError("finalize_fluency_survey_invalid", "rubric_scores must reference every survey artifact", {
      errors: referenceErrors,
    });
  }
}

function validateInputs(context: LoadedFinalizeContext, options: FinalizeDshOptions): ValidatedInputs {
  const rubricScoresPath = resolveRubricScoresPath(context.runDir, options.rubricScores);
  if (!existsSync(rubricScoresPath)) {
    throw environmentError("finalize_rubric_missing", `rubric_scores file not found: ${options.rubricScores}`);
  }
  const hashErrors = [
    ...verifyManifestHashes(context.manifest, options.block, rubricScoresPath),
    ...verifySnapshotBinding({
      manifest: context.manifest,
      runsDir: context.runsDir,
      ...(options.officialRunsDir === undefined ? {} : { officialRunsDir: options.officialRunsDir }),
    }),
  ];
  if (hashErrors.length > 0) {
    throw environmentError("finalize_hash_mismatch", "Manifest hashes or snapshot traceability do not match", {
      errors: hashErrors,
    });
  }
  const transcriptRoot = validateFinalizeTranscripts(context, options);
  const surveyResult = validateSurveyArtifacts(context, options.block);
  const rubricResult = validateRubricScores({
    context,
    options,
    rubricScoresPath,
    transcriptRoot,
  });
  validateSurveyRubricReferences({ block: options.block, rubricResult, surveyResult });
  return {
    rubricScoresPath,
    rubricResult,
    transcriptRoot,
    surveyResult,
  };
}

function archiveTranscripts(context: LoadedFinalizeContext, transcriptRoot: string): ArchivedTranscripts {
  return archiveSanitizedTranscripts({
    sourceRoot: transcriptRoot,
    destRoot: join(context.runDir, ARCHIVED_TRANSCRIPTS_DIR),
  });
}

function revalidateArchivedRubric(input: {
  readonly context: LoadedFinalizeContext;
  readonly options: FinalizeDshOptions;
  readonly artifact: PreparedRubricArtifact;
}): void {
  validateRubricScores({
    context: input.context,
    options: input.options,
    rubricScoresPath: rubricArtifactPath(input.artifact),
    transcriptRoot: join(input.context.runDir, ARCHIVED_TRANSCRIPTS_DIR),
  });
}

function finalizeManifest(input: {
  readonly context: LoadedFinalizeContext;
  readonly archived: ArchivedTranscripts;
  readonly surveyResult: FluencySurveyValidation | null;
  readonly rubricScoresSha256: string;
}): RunManifest {
  const candidate = {
    ...input.context.manifest,
    status: "completed",
    report_path: "report.md",
    result_files: ["manifest.json", "results.json", "report.md", "fixture-resolved.json", "rubric_scores.json"],
    sanitization: input.archived.report,
    rubric_scores_file: "rubric_scores.json",
    fixture_resolved: input.context.manifest.fixture_resolved ?? "fixture-resolved.json",
    rubric_scores_sha256: input.rubricScoresSha256,
    ...(input.surveyResult === null ? {} : { survey_sha256: input.surveyResult.hashes }),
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
  readonly archivedEvidence: ArchivedEvidenceBinding;
  readonly resultsInput: Readonly<Record<string, unknown>>;
}): Record<string, unknown> {
  return {
    ...input.resultsInput,
    block: input.options.block,
    run_id: input.options.runId,
    eval_version: BENCHMARK_VERSION,
    evidence_eligible: input.context.manifest.evidence_eligible,
    simulated_user: input.context.manifest.simulated_user,
    gate: input.context.manifest.gate,
    counts: input.context.manifest.counts,
    limitations: input.context.manifest.limitations,
    rubric_scores_summary: input.validated.rubricResult.summary,
    rubric_scores_file: "rubric_scores.json",
    rubric_scores_sha256: input.archivedEvidence.rubricScoresSha256,
    rubric_evidence_rewrites: input.archivedEvidence.evidenceRewrites,
    transcripts_sanitized_files: input.archived.fileCount,
    sanitization: input.archived.report,
    ...(input.validated.surveyResult === null
      ? {}
      : {
          survey_sha256: input.validated.surveyResult.hashes,
          surveys: input.validated.surveyResult.records,
          survey_gate: {
            pass: input.validated.surveyResult.ok,
            min_comfort: SURVEY_COMFORT_GATE_MIN,
          },
        }),
  };
}

function writeFinalizeOutputs(input: {
  readonly context: LoadedFinalizeContext;
  readonly manifest: RunManifest;
  readonly results: Readonly<Record<string, unknown>>;
}): string {
  const { context, manifest, results } = input;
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
  const resultsInput = resolveResultsInput(options.results, context.runDir);
  const archived = archiveTranscripts(context, validated.transcriptRoot);
  const artifact = stageRubricScores({
    runDir: context.runDir,
    sourcePath: validated.rubricScoresPath,
    scoresFile: validated.rubricResult.data,
    archivedPaths: archived.archivedPaths,
  });
  try {
    revalidateArchivedRubric({ context, options, artifact });
    const archivedEvidence: ArchivedEvidenceBinding = {
      rubricScoresSha256: artifact.sha256,
      evidenceRewrites: artifact.evidenceRewrites,
    };
    const manifest = finalizeManifest({
      context,
      archived,
      surveyResult: validated.surveyResult,
      rubricScoresSha256: archivedEvidence.rubricScoresSha256,
    });
    const results = buildResults({ context, options, validated, archived, archivedEvidence, resultsInput });
    persistPreparedRubric(artifact);
    const reportPath = writeFinalizeOutputs({ context, manifest, results });
    return {
      runDir: context.runDir,
      manifest,
      results,
      reportPath,
      rubricSummary: validated.rubricResult.summary,
    };
  } finally {
    cleanupStagedRubric(artifact);
  }
}
