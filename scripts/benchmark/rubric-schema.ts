import { z } from "zod";

const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/u;

export const dshBlockSchema = z.enum(["agents", "mcp-tools", "proposal-language", "fluency"]);

export const rubricDisagreementSchema = z.strictObject({
  evaluator: z.string().min(1),
  score: z.number(),
  note: z.string().min(1),
});

export const rubricScoreEntrySchema = z.strictObject({
  task_id: z.string().min(1),
  rep: z.number().int().min(1),
  criterion: z.string().min(1),
  score: z.number().int().min(0).max(5),
  evaluator: z.string().min(1),
  evidence: z.array(z.string().min(1)).min(1),
  disagreements: z.array(rubricDisagreementSchema),
  notes: z.string().optional(),
  blind: z.boolean().optional(),
  second_evaluator: z.string().min(1).optional(),
});

export const rubricScoresSchema = z.strictObject({
  schema_version: z.literal(1),
  run_id: z.string().regex(RUN_ID),
  block: dshBlockSchema,
  scores: z.array(rubricScoreEntrySchema),
});

export type RubricScoreEntry = z.infer<typeof rubricScoreEntrySchema>;
export type RubricScoresFile = z.infer<typeof rubricScoresSchema>;
