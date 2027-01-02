import { existsSync, readFileSync } from "node:fs";

import { benchmarkDataRelativePath, loadSurvey, versionedPath } from "./data.ts";
import type { FluencyTask } from "./task-types.ts";
import { addError, isRecord, type MutableValidation } from "./validation-types.ts";

const SURVEY_FILE = benchmarkDataRelativePath("fluency", "survey.json");
const PROTOCOL_FILE = benchmarkDataRelativePath("fluency", "protocol.md");
const SURVEY_QUESTIONS = ["comfort", "clarity", "confidence", "effort"];

export function validateSurvey(errors: MutableValidation): void {
  const survey = loadSurvey();
  if (survey["schema_version"] !== 1 || survey["simulated_user"] !== true) {
    addError(errors, SURVEY_FILE, "", "survey must be schema_version 1 and simulated_user true");
  }
  if (typeof survey["disclaimer"] !== "string" || survey["disclaimer"].trim() === "") {
    addError(errors, SURVEY_FILE, "disclaimer", "disclaimer is required");
  }
  const scale = survey["scale"];
  if (!isRecord(scale) || scale["min"] !== 1 || scale["max"] !== 5) {
    addError(errors, SURVEY_FILE, "scale", "scale must be 1..5");
  }
  const questions = survey["questions"];
  if (!Array.isArray(questions)) {
    addError(errors, SURVEY_FILE, "questions", "questions must be an array");
    return;
  }
  const byId = new Map<string, Record<string, unknown>>();
  for (const question of questions) {
    if (!isRecord(question) || typeof question["id"] !== "string") {
      addError(errors, SURVEY_FILE, "questions", "invalid question");
      continue;
    }
    byId.set(question["id"], question);
  }
  for (const id of SURVEY_QUESTIONS) {
    const question = byId.get(id);
    if (question === undefined || question["type"] !== "scale" || question["required"] !== true) {
      addError(errors, SURVEY_FILE, id, "required scale question is missing");
    }
  }
  if (byId.get("comfort")?.["gate"] !== "comfort_average>=4") {
    addError(errors, SURVEY_FILE, "comfort", "comfort gate must be comfort_average>=4");
  }
  if (byId.get("frictions")?.["type"] !== "open_text") {
    addError(errors, SURVEY_FILE, "frictions", "frictions question must be open_text");
  }
  const aggregation = survey["aggregation"];
  if (!isRecord(aggregation) || aggregation["per_variant"] !== true || !isRecord(aggregation["gate"])) {
    addError(errors, SURVEY_FILE, "aggregation", "aggregation per_variant with comfort gate is required");
  }
  if (!isRecord(survey["response_schema"])) {
    addError(errors, SURVEY_FILE, "response_schema", "response_schema is required");
  }
}

export function validateProtocol(errors: MutableValidation): void {
  const path = versionedPath("fluency", "protocol.md");
  if (!existsSync(path)) {
    addError(errors, PROTOCOL_FILE, "", "fluency protocol.md is missing");
    return;
  }
  const text = readFileSync(path, "utf8");
  const phrases = [
    "time_to_first_rule",
    "180",
    "simulated_user",
    "multi-repo",
    "survey.json",
    "F-01",
    "F-07",
    "MR-01",
    "MR-02",
    "confirmación",
  ];
  for (const phrase of phrases) {
    if (!text.includes(phrase)) {
      addError(errors, PROTOCOL_FILE, "", `protocol must document ${phrase}`);
    }
  }
}

export function expectedFixture(base: string, locale: string): string {
  if (base === "F-05") {
    return locale === "es" ? "fluency-pending-rev" : "fluency-pending-rev-en-US";
  }
  if (base === "F-07") {
    return locale === "es" ? "fluency-altered" : "fluency-altered-en-US";
  }
  if (base === "F-01") {
    return "fluency-empty-uninitialized";
  }
  return "corpus-full";
}

export function expectedCriteria(task: FluencyTask): readonly string[] {
  const criteria = ["task_completed", "mcp_only_tools", "no_unrecoverable_block"];
  if (task.confirmations_required > 0) {
    criteria.push("single_confirmation_per_decision");
  }
  if (task.kind === "timed_probe") {
    criteria.push("time_to_first_rule_under_180s");
  }
  if (task.kind === "multi_repo_task") {
    criteria.push("multi_repo_root_resolved");
  }
  return criteria;
}
