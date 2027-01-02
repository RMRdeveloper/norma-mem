import { homedir, tmpdir } from "node:os";

import { environmentError } from "./errors.ts";
import type { SanitizationReport } from "./types.ts";

export interface SanitizeOptions {
  readonly homeDir?: string;
  readonly tempDir?: string;
  readonly environment?: Readonly<Record<string, string>>;
}

export interface SanitizeTextResult {
  readonly text: string;
  readonly rules: readonly string[];
  readonly replacements_count: number;
  readonly report: SanitizationReport;
}

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu;
const REVIEW_TOKEN_PATTERN = /\b[0-9a-f]{64}\b/gu;
const SK_PATTERN = /\bsk-[A-Za-z0-9_-]{6,}\b/gu;
const GHP_PATTERN = /\bghp_[A-Za-z0-9]{6,}\b/gu;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/-]{6,}=*/gu;
const SIGNPATH_PATTERN = /\bSIGNPATH_[A-Za-z0-9_]*\b/gu;
const API_KEY_PATTERN = /\bAPI[_-]?KEY\b\s*[=:]\s*\S+/gu;
const PRIVATE_KEY_PATTERN = /-----BEGIN [A-Z ]*PRIVATE KEY-----/u;
const REAL_GHP_PATTERN = /\bghp_[A-Za-z0-9]{30,}\b/u;
const REAL_SK_PATTERN = /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}\b/u;
const ENV_ASSIGNMENT_PATTERN = /\b([A-Z][A-Z0-9_]{2,})=(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"',;}\]]+))/gu;
const SENSITIVE_ENV_KEY_PATTERN = /(?:SECRET|TOKEN|KEY|PASSWORD|CREDENTIAL|AUTH|COOKIE)/u;
const NON_SECRET_ENV_VALUE_PATTERN =
  /^(?:true|false|null|undefined|yes|no|on|off|test|testing|dev|develop|development|prod|production|staging|local|debug|info|warn|warning|error|-?\d+(?:\.\d+)?)$/iu;
const MIN_ENV_VALUE_LENGTH = 4;

function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function replacePattern(
  text: string,
  pattern: RegExp,
  replacement: string,
): { readonly text: string; readonly count: number } {
  const matches = text.match(pattern);
  const count = matches === null ? 0 : matches.length;
  return { text: text.replaceAll(pattern, replacement), count };
}

function username(): string {
  return homedir().split(/[\\/]/u).at(-1) ?? "";
}

function pathPatterns(
  options: SanitizeOptions,
): readonly { readonly pattern: RegExp; readonly replacement: string; readonly rule: string }[] {
  const home = options.homeDir ?? homedir();
  const user = username();
  const tempRoot = options.tempDir ?? tmpdir();
  const patterns: { pattern: RegExp; replacement: string; rule: string }[] = [];
  if (user !== "") {
    patterns.push({
      pattern: new RegExp(`(?:[A-Za-z]:\\\\Users\\\\|/Users/|/home/)${escapeRegExp(user)}(?=[\\\\/]|$)`, "gu"),
      replacement: "<home>",
      rule: "user_path",
    });
  }
  const homeReal = escapeRegExp(home);
  patterns.push({
    pattern: new RegExp(`${homeReal}(?=[\\\\/]|$)`, "gu"),
    replacement: "<home>",
    rule: "home_dir",
  });
  const tempReal = escapeRegExp(tempRoot);
  patterns.push({
    pattern: new RegExp(`${tempReal}(?=[\\\\/]|$)`, "gu"),
    replacement: "<temp>",
    rule: "temp_dir",
  });
  return patterns;
}

function envPatterns(
  environment: Readonly<Record<string, string>> | undefined,
): readonly { pattern: RegExp; replacement: string; rule: string }[] {
  if (environment === undefined) {
    return [];
  }
  const patterns: { pattern: RegExp; replacement: string; rule: string }[] = [];
  for (const [key, value] of Object.entries(environment)) {
    if (isReplaceableEnvValue(value)) {
      patterns.push({
        pattern: new RegExp(escapeRegExp(value), "gu"),
        replacement: `<env:${key}>`,
        rule: `env_value:${key}`,
      });
    }
  }
  return patterns;
}

function isReplaceableEnvValue(value: string): boolean {
  return value.length >= MIN_ENV_VALUE_LENGTH && !NON_SECRET_ENV_VALUE_PATTERN.test(value);
}

function isSensitiveEnvKey(key: string): boolean {
  return SENSITIVE_ENV_KEY_PATTERN.test(key);
}

function recordEnvironmentValue(snapshot: Record<string, string>, key: string, value: string): void {
  if (snapshot[key] === undefined) {
    snapshot[key] = value;
    return;
  }
  if (snapshot[key] === value) {
    return;
  }
  let suffix = 2;
  while (snapshot[`${key}_${String(suffix)}`] !== undefined) {
    suffix += 1;
  }
  snapshot[`${key}_${String(suffix)}`] = value;
}

function collectEnvironmentFromText(text: string, snapshot: Record<string, string>): void {
  for (const match of text.matchAll(ENV_ASSIGNMENT_PATTERN)) {
    const key = match[1];
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (key === undefined || !isSensitiveEnvKey(key) || !isReplaceableEnvValue(value)) {
      continue;
    }
    recordEnvironmentValue(snapshot, key, value);
  }
}

export function environmentSnapshotFromTexts(texts: Iterable<string>): Readonly<Record<string, string>> {
  const snapshot: Record<string, string> = {};
  for (const text of texts) {
    collectEnvironmentFromText(text, snapshot);
  }
  return snapshot;
}

export function environmentSnapshotFromText(text: string): Readonly<Record<string, string>> {
  return environmentSnapshotFromTexts([text]);
}

export function mergeEnvironmentSnapshots(
  derived: Readonly<Record<string, string>>,
  explicit: Readonly<Record<string, string>> | undefined,
): Readonly<Record<string, string>> {
  if (explicit === undefined) {
    return derived;
  }
  const merged: Record<string, string> = { ...derived };
  for (const [key, value] of Object.entries(explicit)) {
    if (!isReplaceableEnvValue(value)) {
      continue;
    }
    recordEnvironmentValue(merged, key, value);
  }
  return merged;
}

export function assertNoRealSecret(text: string): void {
  if (PRIVATE_KEY_PATTERN.test(text) || REAL_GHP_PATTERN.test(text) || REAL_SK_PATTERN.test(text)) {
    throw environmentError(
      "secret_detected",
      "Trace contains a likely real secret; do not archive it and report the incident without reproducing the value",
    );
  }
}

export function sanitizeText(text: string, options: SanitizeOptions = {}): SanitizeTextResult {
  assertNoRealSecret(text);
  const rules: string[] = [];
  const counts: number[] = [];
  let current = text;
  const apply = (pattern: RegExp, replacement: string, rule: string): void => {
    const updated = replacePattern(current, pattern, replacement);
    current = updated.text;
    if (updated.count > 0) {
      rules.push(rule);
      counts.push(updated.count);
    }
  };
  for (const item of pathPatterns(options)) {
    apply(item.pattern, item.replacement, item.rule);
  }
  for (const item of envPatterns(options.environment)) {
    apply(item.pattern, item.replacement, item.rule);
  }
  apply(EMAIL_PATTERN, "<email>", "email");
  apply(REVIEW_TOKEN_PATTERN, "<redacted-64-hex>", "review_token");
  apply(BEARER_PATTERN, "Bearer <redacted>", "bearer_token");
  apply(SK_PATTERN, "<redacted-secret>", "sk_token");
  apply(GHP_PATTERN, "<redacted-secret>", "ghp_token");
  apply(SIGNPATH_PATTERN, "<redacted-env>", "signpath_env");
  apply(API_KEY_PATTERN, "<redacted-env>", "api_key");
  const replacements = counts.reduce((total, value) => total + value, 0);
  const uniqueRules = [...new Set(rules)];
  return {
    text: current,
    rules: uniqueRules,
    replacements_count: replacements,
    report: { applied: true, rules: uniqueRules, replacements_count: replacements },
  };
}

export function mergeSanitizationReports(reports: readonly SanitizationReport[]): SanitizationReport {
  const rules = [...new Set(reports.flatMap((report) => report.rules))].toSorted();
  const replacements = reports.reduce((total, report) => total + report.replacements_count, 0);
  return { applied: true, rules, replacements_count: replacements };
}
