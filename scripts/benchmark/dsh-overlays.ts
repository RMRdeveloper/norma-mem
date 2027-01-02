import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parseDocument } from "yaml";

import { benchmarkDataRelativePath, versionedPath } from "./data.ts";
import { sha256File } from "./files.ts";
import type { Locale, McpProfile, OverlayEntry } from "./types.ts";

export const AGENT_DISABLED: readonly string[] = [
  "agent-team",
  "tool-agent-team",
  "subagent",
  "subagent-spawn-in-process",
  "subagent-fork-in-process",
  "tool-subagent-control",
  "tool-subagent",
  "tool-subagent-fork",
  "tool-web",
  "web-search-deepseek",
  "web-deepseek-api",
  "web-fetch-http",
];

export const MCP_DISABLED: readonly string[] = [
  "tool-bash",
  "tool-pwsh",
  "tool-jobs",
  "tool-fs",
  "tool-fs-search",
  "tool-skill",
  "tool-todo",
  "tool-goal",
  "tool-web",
  "web-search-deepseek",
  "web-deepseek-api",
  "web-fetch-http",
  "agent-team",
  "tool-agent-team",
  "subagent",
  "subagent-spawn-in-process",
  "subagent-fork-in-process",
  "tool-subagent-control",
  "tool-subagent",
  "tool-subagent-fork",
  "mcp-resources",
];

export interface OverlaySpec {
  readonly fileName: string;
  readonly overlayId: string;
  readonly role: "agent" | "mcp-only";
  readonly profile: McpProfile;
  readonly locale: Locale;
  readonly args: readonly string[];
  readonly disabled: readonly string[];
}

function makeSpec(fileName: string, role: "agent" | "mcp-only", profile: McpProfile, locale: Locale): OverlaySpec {
  const profileArgs = profile === "full" ? [] : [`--${profile}`];
  return {
    fileName,
    overlayId: fileName.replace(".cordis.yml", ""),
    role,
    profile,
    locale,
    args: ["mcp", ...profileArgs, "--lang", locale],
    disabled: role === "agent" ? AGENT_DISABLED : MCP_DISABLED,
  };
}

export const OVERLAY_SPECS: readonly OverlaySpec[] = [
  makeSpec("agent-no-approve-es.cordis.yml", "agent", "no-approve", "es"),
  makeSpec("agent-no-approve-en-US.cordis.yml", "agent", "no-approve", "en-US"),
  makeSpec("agent-readonly-es.cordis.yml", "agent", "read-only", "es"),
  makeSpec("agent-readonly-en-US.cordis.yml", "agent", "read-only", "en-US"),
  makeSpec("mcp-full-es.cordis.yml", "mcp-only", "full", "es"),
  makeSpec("mcp-full-en-US.cordis.yml", "mcp-only", "full", "en-US"),
  makeSpec("mcp-no-approve-es.cordis.yml", "mcp-only", "no-approve", "es"),
  makeSpec("mcp-no-approve-en-US.cordis.yml", "mcp-only", "no-approve", "en-US"),
  makeSpec("mcp-readonly-es.cordis.yml", "mcp-only", "read-only", "es"),
  makeSpec("mcp-readonly-en-US.cordis.yml", "mcp-only", "read-only", "en-US"),
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function overlayRelativePath(spec: OverlaySpec): string {
  return benchmarkDataRelativePath("dsh", spec.fileName);
}

export function overlayAbsolutePath(spec: OverlaySpec): string {
  return versionedPath("dsh", spec.fileName);
}

export function overlayEntries(): readonly OverlayEntry[] {
  return OVERLAY_SPECS.map((spec) => ({
    role: "mcp",
    overlay_id: spec.overlayId,
    path: overlayRelativePath(spec),
    sha256: sha256File(overlayAbsolutePath(spec)),
    args: spec.args,
    profile: spec.profile,
    locale: spec.locale,
  }));
}

function parseYamlDocument(text: string): unknown {
  const doc = parseDocument(text, {
    customTags: [{ tag: "tag:yaml.org,2002:js", resolve: (value: string) => value }],
  });
  if (doc.errors.length > 0) {
    throw new Error(`YAML parse error: ${doc.errors[0]?.message ?? "unknown"}`);
  }
  return doc.toJS();
}

function checkInsertRow(insert: unknown, spec: OverlaySpec, text: string): readonly string[] {
  const errors: string[] = [];
  if (!Array.isArray(insert) || insert.length !== 1) {
    return ["insert must contain exactly one server row"];
  }
  const row = insert[0];
  if (!isRecord(row) || row["id"] !== "mcp-norma" || row["name"] !== "@deepseek-ai/dsh-mcp-client") {
    errors.push("insert row must be mcp-norma with @deepseek-ai/dsh-mcp-client");
    return errors;
  }
  const config = row["config"];
  if (!isRecord(config)) {
    return ["mcp-norma config must be an object"];
  }
  if (config["serverName"] !== "norma") {
    errors.push("serverName must be norma");
  }
  if (config["transport"] !== "stdio") {
    errors.push("transport must be stdio");
  }
  if (config["command"] !== "norma") {
    errors.push("command must be norma");
  }
  if (JSON.stringify(config["args"]) !== JSON.stringify(spec.args)) {
    errors.push(`args must equal ${JSON.stringify(spec.args)}`);
  }
  if (config["cwd"] !== "process.cwd()" || !text.includes("cwd: !!js process.cwd()")) {
    errors.push("cwd must be !!js process.cwd()");
  }
  if (!isRecord(config["env"]) || Object.keys(config["env"]).length > 0) {
    errors.push("env must be an empty object");
  }
  if (config["toolLoading"] !== "eager") {
    errors.push("toolLoading must be eager");
  }
  if (config["failOnStartupError"] !== true) {
    errors.push("failOnStartupError must be true");
  }
  if (!isRecord(config["reconnect"]) || config["reconnect"]["enabled"] !== false) {
    errors.push("reconnect.enabled must be false");
  }
  if (typeof config["startupTimeoutMs"] !== "number" || config["startupTimeoutMs"] <= 0) {
    errors.push("startupTimeoutMs must be positive");
  }
  if (typeof config["toolCallTimeoutMs"] !== "number" || config["toolCallTimeoutMs"] <= 0) {
    errors.push("toolCallTimeoutMs must be positive");
  }
  return errors;
}

function checkDisabledRows(document: readonly unknown[], spec: OverlaySpec): readonly string[] {
  const errors: string[] = [];
  const disabledIds: string[] = [];
  for (const entry of document.slice(1)) {
    if (!isRecord(entry) || typeof entry["id"] !== "string") {
      errors.push("disabled row must have an id");
      continue;
    }
    if (entry["disabled"] !== true) {
      errors.push(`row ${entry["id"]} must set disabled true`);
    }
    disabledIds.push(entry["id"]);
  }
  if (JSON.stringify(disabledIds) !== JSON.stringify(spec.disabled)) {
    errors.push("disabled row set does not match the expected overlay matrix");
  }
  return errors;
}

function checkForbiddenContent(text: string): readonly string[] {
  const errors: string[] = [];
  if (/\/home\/|\/mnt\/|[A-Za-z]:\\\\|--root/u.test(text)) {
    errors.push("overlay must not contain local paths or --root");
  }
  if (/(?:auth[_-]?token|api[_-]?key|secret|password|bearer|sk-|ghp_|SIGNPATH_)/iu.test(text)) {
    errors.push("overlay must not contain credentials or secrets");
  }
  return errors;
}

export function validateOverlayText(input: { readonly spec: OverlaySpec; readonly text: string }): readonly string[] {
  const errors = [...checkForbiddenContent(input.text)];
  let parsed: unknown;
  try {
    parsed = parseYamlDocument(input.text);
  } catch (error) {
    return [...errors, error instanceof Error ? error.message : "invalid YAML"];
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return [...errors, "overlay must be a non-empty YAML list"];
  }
  const first = parsed[0];
  if (!isRecord(first) || !Array.isArray(first["insert"])) {
    return [...errors, "first row must be - insert: [...]"];
  }
  return [
    ...errors,
    ...checkInsertRow(first["insert"], input.spec, input.text),
    ...checkDisabledRows(parsed, input.spec),
  ];
}

export function validateOverlayFiles(): readonly string[] {
  const errors: string[] = [];
  const dir = versionedPath("dsh");
  if (!existsSync(dir)) {
    return [`${benchmarkDataRelativePath("dsh")} directory is missing`];
  }
  const actual = readdirSync(dir)
    .filter((name) => name.endsWith(".cordis.yml"))
    .toSorted();
  const expected = OVERLAY_SPECS.map((spec) => spec.fileName).toSorted();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    errors.push(`overlay file set mismatch: expected ${expected.join(", ")}`);
  }
  for (const spec of OVERLAY_SPECS) {
    const absolute = overlayAbsolutePath(spec);
    if (!existsSync(absolute)) {
      errors.push(`${overlayRelativePath(spec)}: missing`);
      continue;
    }
    const text = readFileSync(absolute, "utf8");
    for (const message of validateOverlayText({ spec, text })) {
      errors.push(`${overlayRelativePath(spec)}: ${message}`);
    }
  }
  return errors;
}

export function findOverlaySpec(fileNameOrId: string): OverlaySpec | undefined {
  return OVERLAY_SPECS.find((spec) => spec.fileName === fileNameOrId || spec.overlayId === fileNameOrId);
}

export function overlayPathForSpec(spec: OverlaySpec): string {
  return join(versionedPath("dsh"), spec.fileName);
}
