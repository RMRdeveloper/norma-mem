import { join } from "node:path";

import { loadFluencyData } from "../scripts/benchmark/data.ts";
import { sha256File, writeJsonFile, writeTextFile } from "../scripts/benchmark/files.ts";
import { surveyArtifactReference, surveyRelativePath } from "../scripts/benchmark/fluency-survey.ts";
import { criteriaForTask } from "../scripts/benchmark/rubric-validation.ts";
import { catalogTasksFor, repetitionsForBlock } from "../scripts/benchmark/task-matrix.ts";
import type { DshBlock } from "../scripts/benchmark/types.ts";

export function writeTranscripts(root: string, block: DshBlock, split: "all" | "dev"): void {
  const repetitions = repetitionsForBlock(block);
  for (const task of catalogTasksFor(block, split)) {
    for (let rep = 1; rep <= repetitions; rep += 1) {
      const dir = join(root, task.taskId, `rep-${String(rep)}`);
      for (let turn = 1; turn <= task.turns; turn += 1) {
        const events = [
          JSON.stringify({ type: "tool_call", id: `c${String(turn)}`, name: "norma_check" }),
          JSON.stringify({ type: "tool_result", call_id: `c${String(turn)}`, isError: false }),
          JSON.stringify({ type: "final", text: `contacto ana@example.invalid turno ${String(turn)}` }),
        ].join("\n");
        writeTextFile(join(dir, `turn-${String(turn)}.events.jsonl`), `${events}\n`);
        writeTextFile(join(dir, `turn-${String(turn)}.stderr`), "");
        const finalText = turn === 1 ? "contacto ana@example.invalid\nACME_SECRET=valor-secreto\n" : "ok\n";
        writeTextFile(join(dir, `turn-${String(turn)}.final.txt`), finalText);
      }
    }
  }
}

function rubricScoreEntries(
  block: DshBlock,
  split: "all" | "dev",
  includeSurveyReferences: boolean,
): Record<string, unknown>[] {
  const scores: Record<string, unknown>[] = [];
  const repetitions = repetitionsForBlock(block);
  for (const task of catalogTasksFor(block, split)) {
    const ranges = criteriaForTask(block, task.context);
    for (let rep = 1; rep <= repetitions; rep += 1) {
      for (const [rangeIndex, range] of ranges.entries()) {
        const evidence = [`transcripts/${task.taskId}/rep-${String(rep)}/turn-1.events.jsonl#event-1`];
        if (includeSurveyReferences && block === "fluency" && task.variant !== null && rep === 1 && rangeIndex === 0) {
          evidence.push(surveyArtifactReference(task.variant));
        }
        scores.push({
          task_id: task.taskId,
          rep,
          criterion: range.name,
          score: 1,
          evaluator: "evaluator-a",
          evidence,
          disagreements: [],
        });
      }
    }
  }
  return scores;
}

export function writeRubricScores(input: {
  readonly runDir: string;
  readonly runId: string;
  readonly block: DshBlock;
  readonly split: "all" | "dev";
  readonly includeSurveyReferences?: boolean;
}): { readonly path: string; readonly hash: string } {
  const path = join(input.runDir, "rubric_scores.json");
  writeJsonFile(path, {
    schema_version: 1,
    run_id: input.runId,
    block: input.block,
    scores: rubricScoreEntries(input.block, input.split, input.includeSurveyReferences !== false),
  });
  return { path, hash: sha256File(path) };
}

export function writeSurveys(
  runDir: string,
  mutate?: (variant: string, payload: Record<string, unknown>) => void,
): void {
  for (const variant of loadFluencyData().variants.map((item) => item.id)) {
    const payload: Record<string, unknown> = {
      schema_version: 1,
      variant,
      task_id: `SURVEY-${variant}`,
      evaluator: "simulated-evaluator",
      simulated_user: true,
      comfort: 4,
      clarity: 4,
      confidence: 4,
      effort: 2,
      frictions: "",
    };
    mutate?.(variant, payload);
    writeJsonFile(join(runDir, surveyRelativePath(variant)), payload);
  }
}

export function expectedRubricEntries(block: DshBlock, split: "all" | "dev"): number {
  let entries = 0;
  const repetitions = repetitionsForBlock(block);
  for (const task of catalogTasksFor(block, split)) {
    entries += criteriaForTask(block, task.context).length * repetitions;
  }
  return entries;
}
