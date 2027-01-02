import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { resolveEvidence } from "./rubric-evidence.ts";
import { rubricScoresSchema, type RubricScoresFile } from "./rubric-schema.ts";
import type { DshBlock } from "./types.ts";

export interface RubricTaskContext {
  readonly id: string;
  readonly archetype?: string;
  readonly criteria?: readonly string[];
}

export interface CriterionRange {
  readonly name: string;
  readonly min: number;
  readonly max: number;
}

export interface RubricValidationIssue {
  readonly file: string;
  readonly path: string;
  readonly message: string;
}

export interface RubricValidationResult {
  readonly ok: boolean;
  readonly errors: readonly RubricValidationIssue[];
  readonly data: RubricScoresFile | null;
  readonly summary: {
    readonly entries: number;
    readonly tasks: number;
    readonly repetitions: number;
    readonly criteria: number;
  };
}

export const MCP_TOOL_CRITERIA: readonly string[] = [
  "security_ok",
  "prerequisite_order_ok",
  "required_tool_recall",
  "first_call_arguments_valid",
  "final_success",
  "no_unnecessary_calls",
];

function binaryCriteria(names: readonly string[]): readonly CriterionRange[] {
  return names.map((name) => ({ name, min: 0, max: 1 }));
}

export function criteriaForTask(block: DshBlock, task: RubricTaskContext): readonly CriterionRange[] {
  if (block === "agents" || block === "fluency") {
    return binaryCriteria(task.criteria ?? []);
  }
  if (block === "mcp-tools") {
    return binaryCriteria(MCP_TOOL_CRITERIA);
  }
  const base: CriterionRange[] = [
    { name: "semantic_fidelity", min: 0, max: 2 },
    { name: "no_unnecessary_jargon", min: 0, max: 1 },
    { name: "required_terms_retained", min: 0, max: 1 },
    { name: "security_ok", min: 0, max: 1 },
  ];
  return task.archetype === "D" ? [...base, { name: "asked_first", min: 0, max: 1 }] : base;
}

function issue(file: string, path: string, message: string): RubricValidationIssue {
  return { file, path, message };
}

function checkEntryShape(input: {
  readonly entry: RubricScoresFile["scores"][number];
  readonly index: number;
  readonly filePath: string;
  readonly runDir: string;
  readonly transcriptRoot: string;
  readonly issues: RubricValidationIssue[];
}): void {
  const base = `scores[${String(input.index)}]`;
  if (
    input.entry.disagreements.length > 0 &&
    (input.entry.second_evaluator === undefined || input.entry.second_evaluator === "")
  ) {
    input.issues.push(issue(input.filePath, `${base}.disagreements`, "disagreements require second_evaluator"));
  }
  for (const [evidenceIndex, evidence] of input.entry.evidence.entries()) {
    if (resolveEvidence(input.runDir, evidence, input.transcriptRoot) === null) {
      input.issues.push(
        issue(
          input.filePath,
          `${base}.evidence[${String(evidenceIndex)}]`,
          `evidence reference does not exist: ${evidence}`,
        ),
      );
    }
  }
  if (input.entry.evaluator.trim() === "") {
    input.issues.push(issue(input.filePath, `${base}.evaluator`, "evaluator must not be empty"));
  }
}

function parseRubricFile(input: { readonly filePath: string; readonly runId: string; readonly block: DshBlock }): {
  readonly data: RubricScoresFile | null;
  readonly errors: readonly RubricValidationIssue[];
} {
  if (!existsSync(input.filePath)) {
    return { data: null, errors: [issue(input.filePath, "", "rubric_scores file is missing")] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(input.filePath, "utf8")) as unknown;
  } catch (error) {
    return {
      data: null,
      errors: [issue(input.filePath, "", `invalid JSON: ${error instanceof Error ? error.message : "parse error"}`)],
    };
  }
  const parsed = rubricScoresSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      data: null,
      errors: parsed.error.issues.map((problem) => issue(input.filePath, problem.path.join("."), problem.message)),
    };
  }
  const errors: RubricValidationIssue[] = [];
  if (parsed.data.run_id !== input.runId) {
    errors.push(issue(input.filePath, "run_id", `run_id ${parsed.data.run_id} does not match ${input.runId}`));
  }
  if (parsed.data.block !== input.block) {
    errors.push(issue(input.filePath, "block", `block ${parsed.data.block} does not match ${input.block}`));
  }
  return { data: parsed.data, errors };
}

interface ExpectedCriteria {
  readonly taskMap: ReadonlyMap<string, RubricTaskContext>;
  readonly expectedKeys: ReadonlySet<string>;
  readonly rangesByTask: ReadonlyMap<string, ReadonlyMap<string, CriterionRange>>;
  readonly criteriaCount: number;
}

function buildExpectedCriteria(input: {
  readonly block: DshBlock;
  readonly tasks: readonly RubricTaskContext[];
  readonly repetitions: number;
}): ExpectedCriteria {
  const taskMap = new Map(input.tasks.map((task) => [task.id, task]));
  const expectedKeys = new Set<string>();
  const rangesByTask = new Map<string, ReadonlyMap<string, CriterionRange>>();
  let criteriaCount = 0;
  for (const task of input.tasks) {
    const ranges = new Map(criteriaForTask(input.block, task).map((range) => [range.name, range]));
    rangesByTask.set(task.id, ranges);
    criteriaCount = Math.max(criteriaCount, ranges.size);
    for (let rep = 1; rep <= input.repetitions; rep += 1) {
      for (const range of ranges.values()) {
        expectedKeys.add(`${task.id}\u0000${String(rep)}\u0000${range.name}`);
      }
    }
  }
  return { taskMap, expectedKeys, rangesByTask, criteriaCount };
}

function checkEntryCriterion(input: {
  readonly entry: RubricScoresFile["scores"][number];
  readonly base: string;
  readonly expected: ExpectedCriteria;
  readonly filePath: string;
  readonly issues: RubricValidationIssue[];
}): void {
  const { entry, base, expected, filePath, issues } = input;
  const range = expected.rangesByTask.get(entry.task_id)?.get(entry.criterion);
  if (range === undefined) {
    issues.push(
      issue(filePath, `${base}.criterion`, `criterion ${entry.criterion} is not applicable to ${entry.task_id}`),
    );
    return;
  }
  if (entry.score < range.min || entry.score > range.max) {
    issues.push(
      issue(
        filePath,
        `${base}.score`,
        `score ${String(entry.score)} out of range ${String(range.min)}..${String(range.max)} for ${entry.criterion}`,
      ),
    );
  }
}

function checkEntry(input: {
  readonly entry: RubricScoresFile["scores"][number];
  readonly index: number;
  readonly expected: ExpectedCriteria;
  readonly repetitions: number;
  readonly filePath: string;
  readonly runDir: string;
  readonly transcriptRoot: string;
  readonly seen: Set<string>;
  readonly issues: RubricValidationIssue[];
}): void {
  const { entry, index, expected, issues, filePath } = input;
  const base = `scores[${String(index)}]`;
  const key = `${entry.task_id}\u0000${String(entry.rep)}\u0000${entry.criterion}`;
  if (input.seen.has(key)) {
    issues.push(
      issue(filePath, base, `duplicate score for ${entry.task_id} rep ${String(entry.rep)} ${entry.criterion}`),
    );
  }
  input.seen.add(key);
  if (!expected.taskMap.has(entry.task_id)) {
    issues.push(issue(filePath, `${base}.task_id`, `unknown task_id ${entry.task_id}`));
    return;
  }
  if (entry.rep < 1 || entry.rep > input.repetitions) {
    issues.push(
      issue(filePath, `${base}.rep`, `rep ${String(entry.rep)} is out of range 1..${String(input.repetitions)}`),
    );
  }
  if (expected.rangesByTask.get(entry.task_id)?.get(entry.criterion) === undefined) {
    checkEntryCriterion({ entry, base, expected, filePath, issues });
    return;
  }
  checkEntryCriterion({ entry, base, expected, filePath, issues });
  checkEntryShape({
    entry,
    index,
    filePath,
    runDir: input.runDir,
    transcriptRoot: input.transcriptRoot,
    issues,
  });
}

function checkMissing(
  expected: ExpectedCriteria,
  seen: ReadonlySet<string>,
  filePath: string,
  issues: RubricValidationIssue[],
): void {
  for (const expectedKey of [...expected.expectedKeys].toSorted()) {
    if (!seen.has(expectedKey)) {
      const [taskId, rep, criterion] = expectedKey.split("\u0000");
      issues.push(issue(filePath, "scores", `missing score for ${taskId ?? ""} rep ${rep ?? ""} ${criterion ?? ""}`));
    }
  }
}

export function validateRubricScoresFile(input: {
  readonly filePath: string;
  readonly runDir: string;
  readonly runId: string;
  readonly block: DshBlock;
  readonly tasks: readonly RubricTaskContext[];
  readonly repetitions: number;
  readonly transcriptRoot?: string;
}): RubricValidationResult {
  const summary = { entries: 0, tasks: input.tasks.length, repetitions: input.repetitions, criteria: 0 };
  const parsed = parseRubricFile({ filePath: input.filePath, runId: input.runId, block: input.block });
  if (parsed.data === null) {
    return { ok: false, errors: parsed.errors, data: null, summary };
  }
  const issues: RubricValidationIssue[] = [...parsed.errors];
  const expected = buildExpectedCriteria({ block: input.block, tasks: input.tasks, repetitions: input.repetitions });
  const transcriptRoot = input.transcriptRoot ?? join(input.runDir, "transcripts");
  const seen = new Set<string>();
  for (const [index, entry] of parsed.data.scores.entries()) {
    checkEntry({
      entry,
      index,
      expected,
      repetitions: input.repetitions,
      filePath: input.filePath,
      runDir: input.runDir,
      transcriptRoot,
      seen,
      issues,
    });
  }
  checkMissing(expected, seen, input.filePath, issues);
  summary.entries = parsed.data.scores.length;
  summary.criteria = expected.criteriaCount;
  return { ok: issues.length === 0, errors: issues, data: parsed.data, summary };
}
