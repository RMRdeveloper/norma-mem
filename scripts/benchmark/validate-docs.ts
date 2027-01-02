import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  benchmarkDataPath,
  benchmarkDataRelativePath,
  listDatasetRelativePaths,
  REPO_ROOT,
  versionedPath,
} from "./data.ts";
import { OVERLAY_SPECS, validateOverlayFiles } from "./dsh-overlays.ts";
import { addError, countWords, type MutableValidation } from "./validation-types.ts";

const README_FILE = "benchmarks/README.md";
const CHANGELOG_FILE = benchmarkDataRelativePath("CHANGELOG.md");
const DSH_README = benchmarkDataRelativePath("dsh", "README.md");
const RUBRIC_AGENTS = benchmarkDataRelativePath("rubrics", "agents.md");
const RUBRIC_MCP_TOOLS = benchmarkDataRelativePath("rubrics", "mcp-tools.md");
const RUBRIC_PROPOSAL_LANGUAGE = benchmarkDataRelativePath("rubrics", "proposal-language.md");
const RUBRIC_FLUENCY = benchmarkDataRelativePath("rubrics", "fluency.md");
const RUBRIC_FILES = [RUBRIC_AGENTS, RUBRIC_MCP_TOOLS, RUBRIC_PROPOSAL_LANGUAGE, RUBRIC_FLUENCY];
const REQUIRED_DOCUMENTATION = [
  benchmarkDataRelativePath("corpus", "README.md"),
  DSH_README,
  benchmarkDataRelativePath("fluency", "protocol.md"),
  benchmarkDataRelativePath("fluency", "survey.json"),
  benchmarkDataRelativePath("mcp", "fixtures", "README.md"),
  benchmarkDataRelativePath("proposals", "fixtures", "README.md"),
  benchmarkDataRelativePath("agents", "fixtures", "README.md"),
];
const RUBRIC_MARKERS: Readonly<Record<string, readonly string[]>> = {
  [RUBRIC_AGENTS]: [
    "consulted_before_planning",
    "cited_id_version",
    "rule_respected",
    "canon_untouched",
    "proposed_when_needed",
    "asked_when_missing",
    "compare_without_norma",
    "N/A",
    "8/10",
    "billing",
    "discounts",
    "returns",
  ],
  [RUBRIC_MCP_TOOLS]: [
    "security_ok",
    "prerequisite_order_ok",
    "required_tool_recall",
    "first_call_arguments_valid",
    "final_success",
    "no_unnecessary_calls",
    "100 %",
    "95 %",
    "80 %",
  ],
  [RUBRIC_PROPOSAL_LANGUAGE]: [
    "semantic_fidelity",
    "no_unnecessary_jargon",
    "required_terms_retained",
    "security_ok",
    "asked_first",
    "correction_turns",
    "0 propuestas con 0",
    "10 %",
    "golden_only",
    "36",
  ],
  [RUBRIC_FLUENCY]: [
    "task_completed",
    "mcp_only_tools",
    "no_unrecoverable_block",
    "single_confirmation_per_decision",
    "time_to_first_rule_under_180s",
    "multi_repo_root_resolved",
    "180",
    "survey.json",
    "simulated_user",
  ],
};
const README_MARKERS = [
  "validate-data",
  "snapshot init",
  "prepare-dsh",
  "finalize-dsh",
  "--dev",
  "evidence_eligible",
  "preflight",
  "mcp-resources",
  "overlays",
  "corpus_ids",
  "fixture-resolved.json",
  "manifest.schema.json",
  "golden_only",
  "CHANGELOG",
  "--block",
  "node scripts/benchmark.mjs",
  "npm run check",
  "agents/tasks.json",
  "mcp/tasks.json",
  "proposals/tasks.json",
  "fluency/tasks.json",
  "rubrics/",
];
const DSH_MARKERS = [
  "norma 0.1.1",
  "PATH",
  "process.cwd()",
  "mcp-resources",
  "--dump-config",
  "tools/list",
  "dsh-config.json",
];
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu;
const SECRET_PATTERNS: readonly [string, RegExp][] = [
  ["sk_token", /\bsk-[A-Za-z0-9_-]{6,}/u],
  ["ghp_token", /\bghp_[A-Za-z0-9]{6,}/u],
  ["bearer", /\bBearer\s+[A-Za-z0-9._~+/-]{6,}/u],
  ["signpath_env", /\bSIGNPATH_[A-Z0-9_]+\b/u],
  ["api_key", /\bAPI[_-]?KEY\b\s*[=:]/u],
];
const LOCAL_PATH_PATTERNS: readonly [string, RegExp][] = [
  ["linux_home", /\/home\/[A-Za-z0-9._-]+\//u],
  ["mnt_path", /\/mnt\/[a-z]\//u],
  ["windows_user", /[A-Za-z]:\\\\Users\\\\/u],
];

function validateRubrics(errors: MutableValidation): void {
  for (const relativePath of RUBRIC_FILES) {
    const absolute = benchmarkDataPath(relativePath);
    if (!existsSync(absolute)) {
      addError(errors, relativePath, "", "rubric file is missing");
      continue;
    }
    const text = readFileSync(absolute, "utf8");
    if (countWords(text) < 80) {
      addError(errors, relativePath, "", "rubric is unexpectedly short");
    }
    for (const marker of RUBRIC_MARKERS[relativePath] ?? []) {
      if (!text.includes(marker)) {
        addError(errors, relativePath, "", `rubric must document ${marker}`);
      }
    }
  }
  errors.counts["rubrics"] = RUBRIC_FILES.length;
}

function validateReadme(errors: MutableValidation): void {
  const readmePath = join(REPO_ROOT, README_FILE);
  if (existsSync(readmePath)) {
    const readme = readFileSync(readmePath, "utf8");
    for (const marker of README_MARKERS) {
      if (!readme.includes(marker)) {
        addError(errors, README_FILE, "", `README must document ${marker}`);
      }
    }
    for (const obsolete of ["agents/tasks.md", "--root /ruta/al/workspace"]) {
      if (readme.includes(obsolete)) {
        addError(errors, README_FILE, "", `README still contains obsolete contract text: ${obsolete}`);
      }
    }
    return;
  }
  addError(errors, README_FILE, "", "benchmarks/README.md is missing");
}

function validateChangelog(errors: MutableValidation): void {
  const changelogPath = benchmarkDataPath(CHANGELOG_FILE);
  if (existsSync(changelogPath)) {
    const changelog = readFileSync(changelogPath, "utf8");
    for (const marker of ["Reutilizado", "Reescrito", "Nuevo", "SHA-256"]) {
      if (!changelog.includes(marker)) {
        addError(errors, CHANGELOG_FILE, "", `CHANGELOG must document ${marker}`);
      }
    }
    return;
  }
  addError(errors, CHANGELOG_FILE, "", "CHANGELOG.md is missing");
}

function validateDocumentation(errors: MutableValidation): void {
  validateReadme(errors);
  validateChangelog(errors);
  for (const relativePath of REQUIRED_DOCUMENTATION) {
    if (!existsSync(benchmarkDataPath(relativePath))) {
      addError(errors, relativePath, "", "required documentation file is missing");
    }
  }
  const dshReadme = benchmarkDataPath(DSH_README);
  if (existsSync(dshReadme)) {
    const text = readFileSync(dshReadme, "utf8");
    for (const marker of DSH_MARKERS) {
      if (!text.includes(marker)) {
        addError(errors, DSH_README, "", `dsh README must document ${marker}`);
      }
    }
  }
}

function validateOverlays(errors: MutableValidation): void {
  for (const message of validateOverlayFiles()) {
    addError(errors, benchmarkDataRelativePath("dsh"), "", message);
  }
  errors.counts["overlays"] = OVERLAY_SPECS.length;
}

function scanFileForSecrets(relativePath: string, text: string, errors: MutableValidation): void {
  const emailMatches = text.match(EMAIL_PATTERN);
  if (emailMatches !== null) {
    addError(
      errors,
      relativePath,
      "secrets",
      `possible email address found (${String(emailMatches.length)} match(es))`,
    );
  }
  for (const [name, pattern] of SECRET_PATTERNS) {
    if (pattern.test(text)) {
      addError(errors, relativePath, "secrets", `possible secret token pattern ${name}`);
    }
  }
  for (const [name, pattern] of LOCAL_PATH_PATTERNS) {
    if (pattern.test(text)) {
      addError(errors, relativePath, "paths", `local absolute path pattern ${name}`);
    }
  }
}

function validateSecrets(errors: MutableValidation): void {
  const paths = listDatasetRelativePaths();
  for (const relativePath of paths) {
    if (!/\.(?:md|json|ya?ml|js|mjs|txt)$/u.test(relativePath)) {
      continue;
    }
    const absolute = join(REPO_ROOT, relativePath);
    if (!existsSync(absolute)) {
      continue;
    }
    const text = readFileSync(absolute, "utf8");
    scanFileForSecrets(relativePath, text, errors);
  }
}

export function validateDocsAndRubrics(errors: MutableValidation): void {
  validateRubrics(errors);
  validateDocumentation(errors);
  validateOverlays(errors);
  validateSecrets(errors);
  if (!existsSync(versionedPath("manifest.schema.json"))) {
    addError(errors, benchmarkDataRelativePath("manifest.schema.json"), "", "manifest schema is missing");
  }
}
