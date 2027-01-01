import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const EXPECTED_APP_VERSION = "0.1.0";
export const EXPECTED_VERSION = `norma ${EXPECTED_APP_VERSION}\n`;
export const EXPECTED_RULE_VERSION = 1;
export const RULE_ID = "REG-SEA-001";
export const PROPOSAL_ID = "P-0001";
export const APPROVER = "Ana Pérez";
export const OWNER = "Ventas";
export const LEDGER_SEQUENCE = 1;
export const PROPOSAL_KIND = Object.freeze({ CREATE: "create" });
export const PROPOSAL_STATUS = Object.freeze({ PENDING: "pending", APPROVED: "approved" });
export const RULE_STATUS = Object.freeze({ ACTIVE: "active" });
const CHILD_TIMEOUT_MS = 30000;
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024;

export const LOCALES = Object.freeze(["es", "en-US"]);
export const LOCALE_FIXTURES = Object.freeze({
  es: Object.freeze({
    helpMarker: "Uso: norma <comando>",
    title: "Descuento máximo",
    body: "El descuento manual máximo es del 15 % sobre el subtotal.",
    query: "descuento",
  }),
  "en-US": Object.freeze({
    helpMarker: "Usage: norma <command>",
    title: "Maximum discount",
    body: "The maximum manual discount is 15% of the subtotal.",
    query: "discount",
  }),
});
export const TOOL_NAMES = Object.freeze({
  INIT_PROJECT: "norma_init_project",
  CONTEXT: "norma_context",
  SEARCH: "norma_search_rules",
  GET: "norma_get_rule",
  LIST_RULES: "norma_list_rules",
  LIST_PROPOSALS: "norma_list_proposals",
  REVIEW_PROPOSAL: "norma_review_proposal",
  PROPOSE_CHANGE: "norma_propose_change",
  APPROVE_PROPOSAL: "norma_approve_proposal",
  REJECT_PROPOSAL: "norma_reject_proposal",
  CHECK: "norma_check",
});
export const REQUIRED_TOOLS = Object.freeze([
  TOOL_NAMES.CONTEXT,
  TOOL_NAMES.SEARCH,
  TOOL_NAMES.GET,
  TOOL_NAMES.LIST_RULES,
  TOOL_NAMES.PROPOSE_CHANGE,
  TOOL_NAMES.REVIEW_PROPOSAL,
  TOOL_NAMES.LIST_PROPOSALS,
  TOOL_NAMES.APPROVE_PROPOSAL,
  TOOL_NAMES.REJECT_PROPOSAL,
  TOOL_NAMES.CHECK,
]);
export const EXPECTED_STATS = Object.freeze({
  rules: 1,
  active: 1,
  deprecated: 0,
  proposals: 1,
  pending: 0,
  ledger_entries: LEDGER_SEQUENCE,
});

function isAllowedChildEnvKey(key) {
  const normalizedKey = key.toUpperCase();
  return !(normalizedKey.startsWith("NORMA_") || normalizedKey.startsWith("NODE_") || normalizedKey === "PATH");
}

export function createChildEnv(emptyBinDir) {
  const inheritedEntries = Object.entries(process.env).filter(([key]) => isAllowedChildEnvKey(key));
  return { ...Object.fromEntries(inheritedEntries), PATH: emptyBinDir };
}

export function verifyNodeIsHidden(env) {
  const probe = spawnSync("node", ["--version"], { env, encoding: "utf8" });
  if (probe.error === undefined) {
    throw new Error("Smoke environment still resolves node from PATH; refusing to continue.");
  }
  if (probe.error.code !== "ENOENT") {
    throw new Error(`Could not verify that node is hidden from PATH: ${probe.error.message}`, {
      cause: probe.error,
    });
  }
}

export function runBinary({ binaryPath, args, cwd, env, input = "" }) {
  const outcome = spawnSync(binaryPath, args, {
    cwd,
    env,
    encoding: "utf8",
    input,
    timeout: CHILD_TIMEOUT_MS,
    maxBuffer: MAX_OUTPUT_BYTES,
  });
  if (outcome.error !== undefined) {
    throw new Error(`Could not run ${binaryPath} ${args.join(" ")}: ${outcome.error.message}`, {
      cause: outcome.error,
    });
  }
  if (outcome.stdout === null || outcome.stderr === null) {
    throw new Error(`Missing output from ${binaryPath} ${args.join(" ")}.`);
  }
  return { status: outcome.status, stdout: outcome.stdout, stderr: outcome.stderr };
}

export function expectSuccess(outcome, label) {
  if (outcome.status !== 0) {
    throw new Error(`${label} failed with exit code ${outcome.status ?? "unknown"}: ${outcome.stderr}`);
  }
  if (outcome.stderr !== "") {
    throw new Error(`${label} wrote to stderr: ${outcome.stderr}`);
  }
  return outcome.stdout;
}

export function expectCommand({ binaryPath, args, cwd, env, label }) {
  return expectSuccess(runBinary({ binaryPath, args, cwd, env }), label);
}

export function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} did not return valid JSON: ${text}`, { cause: error });
  }
}

export function parseJsonCommand({ binaryPath, args, cwd, env, label }) {
  return parseJson(expectCommand({ binaryPath, args, cwd, env, label }), label);
}

export function readWorkspaceLocale(workDir) {
  const config = parseJson(readFileSync(join(workDir, "norma", "config.json"), "utf8"), "config.json");
  return config.locale;
}
