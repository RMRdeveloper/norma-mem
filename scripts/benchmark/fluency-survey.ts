import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { loadFluencyData } from "./data.ts";
import { sha256File } from "./files.ts";
import type { RubricScoresFile } from "./rubric-schema.ts";

export const SURVEY_SCALE_MIN = 1;
export const SURVEY_SCALE_MAX = 5;
export const SURVEY_COMFORT_GATE_MIN = 4;

const SURVEY_DIRECTORY = "surveys";
const SURVEY_FILENAME = "survey.json";
const ARTIFACT_PREFIX = "artifact:";

export const fluencySurveyResponseSchema = z.strictObject({
  schema_version: z.literal(1).optional(),
  variant: z.string().min(1),
  task_id: z.string().min(1),
  evaluator: z.string().min(1),
  simulated_user: z.literal(true),
  comfort: z.number().int().min(SURVEY_SCALE_MIN).max(SURVEY_SCALE_MAX),
  clarity: z.number().int().min(SURVEY_SCALE_MIN).max(SURVEY_SCALE_MAX),
  confidence: z.number().int().min(SURVEY_SCALE_MIN).max(SURVEY_SCALE_MAX),
  effort: z.number().int().min(SURVEY_SCALE_MIN).max(SURVEY_SCALE_MAX),
  frictions: z.string(),
});

export type FluencySurveyResponse = z.infer<typeof fluencySurveyResponseSchema>;

export interface FluencySurveyRecord {
  readonly variant: string;
  readonly path: string;
  readonly sha256: string;
  readonly comfort: number;
  readonly simulated_user: true;
  readonly gate_pass: boolean;
}

export interface FluencySurveyValidation {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly records: readonly FluencySurveyRecord[];
  readonly hashes: Readonly<Record<string, string>>;
  readonly variants: readonly string[];
  readonly taskVariantById: ReadonlyMap<string, string>;
}

export function surveyRelativePath(variant: string): string {
  return `${SURVEY_DIRECTORY}/${variant}/${SURVEY_FILENAME}`;
}

export function surveyArtifactReference(variant: string): string {
  return `${ARTIFACT_PREFIX}${surveyRelativePath(variant)}`;
}

interface VariantSurveyOutcome {
  readonly record: FluencySurveyRecord | null;
  readonly errors: readonly string[];
}

function validateVariantSurvey(runDir: string, variant: string): VariantSurveyOutcome {
  const relativePath = surveyRelativePath(variant);
  const absolute = join(runDir, relativePath);
  if (!existsSync(absolute)) {
    return { record: null, errors: [`missing survey for variant ${variant}: ${relativePath}`] };
  }
  let rawSurvey: unknown;
  try {
    rawSurvey = JSON.parse(readFileSync(absolute, "utf8")) as unknown;
  } catch (error) {
    return {
      record: null,
      errors: [
        `survey for variant ${variant} is not valid JSON: ${error instanceof Error ? error.message : "parse error"}`,
      ],
    };
  }
  const parsed = fluencySurveyResponseSchema.safeParse(rawSurvey);
  if (!parsed.success) {
    return {
      record: null,
      errors: parsed.error.issues.map(
        (issue) => `survey ${relativePath} invalid at ${issue.path.join(".")}: ${issue.message}`,
      ),
    };
  }
  const errors: string[] = [];
  if (parsed.data.variant !== variant) {
    errors.push(`survey ${relativePath} declares variant ${parsed.data.variant} instead of ${variant}`);
  }
  const gatePass = parsed.data.comfort >= SURVEY_COMFORT_GATE_MIN;
  if (!gatePass) {
    errors.push(
      `survey comfort gate failed for variant ${variant}: ${String(parsed.data.comfort)} < ${String(SURVEY_COMFORT_GATE_MIN)}`,
    );
  }
  return {
    record: {
      variant,
      path: relativePath,
      sha256: sha256File(absolute),
      comfort: parsed.data.comfort,
      simulated_user: parsed.data.simulated_user,
      gate_pass: gatePass,
    },
    errors,
  };
}

export function validateFluencySurveys(runDir: string): FluencySurveyValidation {
  const fluencyData = loadFluencyData();
  const variants = fluencyData.variants.filter((variant) => variant.survey_required).map((variant) => variant.id);
  const taskVariantById = new Map(fluencyData.tasks.map((task) => [task.id, task.variant]));
  const errors: string[] = [];
  const records: FluencySurveyRecord[] = [];
  const hashes: Record<string, string> = {};
  for (const variant of variants) {
    const outcome = validateVariantSurvey(runDir, variant);
    errors.push(...outcome.errors);
    if (outcome.record !== null) {
      records.push(outcome.record);
      hashes[variant] = outcome.record.sha256;
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    records,
    hashes,
    variants,
    taskVariantById,
  };
}

export function checkSurveyRubricReferences(input: {
  readonly scores: RubricScoresFile["scores"];
  readonly survey: FluencySurveyValidation;
}): readonly string[] {
  const errors: string[] = [];
  for (const variant of input.survey.variants) {
    const expectedReference = surveyArtifactReference(variant);
    const referenced = input.scores.some(
      (entry) =>
        input.survey.taskVariantById.get(entry.task_id) === variant &&
        entry.evidence.some((reference) => (reference.split("#")[0] ?? reference) === expectedReference),
    );
    if (!referenced) {
      errors.push(`rubric_scores must reference ${expectedReference} for variant ${variant}`);
    }
  }
  return errors;
}
