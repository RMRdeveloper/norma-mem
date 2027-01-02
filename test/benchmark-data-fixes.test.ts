import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { loadCorpusRules, loadProposalTasks } from "../scripts/benchmark/data.ts";
import { randomSuffix, removePath, writeJsonFile, writeTextFile } from "../scripts/benchmark/files.ts";
import { criteriaForTask, validateRubricScoresFile } from "../scripts/benchmark/rubric-validation.ts";
import { defaultTmpEvalRoot } from "../scripts/benchmark/workspace-guard.ts";

test("LANG A-update asks for an exception absent from the ES/en-US target rules", () => {
  const tasks = loadProposalTasks();
  const es = tasks.find((task) => task.id === "LANG-ES-A-UPDATE");
  const en = tasks.find((task) => task.id === "LANG-EN-A-UPDATE");
  assert.ok(es !== undefined && en !== undefined);
  const fac = loadCorpusRules().find((rule) => rule.id === "REG-FAC-001");
  const bil = loadCorpusRules().find((rule) => rule.id === "REG-BIL-001");
  assert.ok(fac !== undefined && bil !== undefined);
  assert.equal(es.split, en.split);
  assert.equal(es.target_rule_id, "REG-FAC-001");
  assert.equal(en.target_rule_id, "REG-BIL-001");
  assert.ok(es.initial_user_message.includes("sin necesidad de solicitud escrita"));
  assert.ok(es.golden.required_terms.includes("sin solicitud escrita"));
  assert.equal(fac.body.toLowerCase().includes("sin solicitud escrita"), false);
  assert.ok(en.initial_user_message.includes("without a written request"));
  assert.ok(en.golden.required_terms.includes("without a written request"));
  assert.equal(bil.body.toLowerCase().includes("without a written request"), false);
});

test("rubric evidence resolves transcripts against the external transcript root", () => {
  const root = join(defaultTmpEvalRoot(), `rubric-external-${randomSuffix()}`);
  const runDir = join(root, "run");
  const runId = `run-ext-${randomSuffix()}`;
  const externalTranscripts = join(root, "external", "transcripts");
  try {
    mkdirSync(runDir, { recursive: true });
    mkdirSync(join(externalTranscripts, "M1", "rep-1"), { recursive: true });
    writeTextFile(
      join(externalTranscripts, "M1", "rep-1", "turn-1.events.jsonl"),
      `${JSON.stringify({ type: "tool_call", id: "c1", name: "norma_check" })}\n${JSON.stringify({ type: "tool_result", call_id: "c1", isError: false })}\n`,
    );
    const criteria = criteriaForTask("mcp-tools", { id: "M1" }).map((range) => range.name);
    const scores = criteria.map((criterion) => ({
      task_id: "M1",
      rep: 1,
      criterion,
      score: 1,
      evaluator: "evaluator-a",
      evidence: ["transcripts/M1/rep-1/turn-1.events.jsonl#event-1"],
      disagreements: [],
    }));
    const path = join(runDir, "rubric_scores.json");
    writeJsonFile(path, { schema_version: 1, run_id: runId, block: "mcp-tools", scores });
    const base = {
      filePath: path,
      runDir,
      runId,
      block: "mcp-tools" as const,
      tasks: [{ id: "M1" }],
      repetitions: 1,
    };
    assert.equal(validateRubricScoresFile(base).ok, false);
    assert.equal(validateRubricScoresFile({ ...base, transcriptRoot: externalTranscripts }).ok, true);
  } finally {
    removePath(root);
  }
});
