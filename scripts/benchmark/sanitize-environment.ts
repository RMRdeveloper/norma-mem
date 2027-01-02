const ENV_ASSIGNMENT_PATTERN =
  /\b([A-Z][A-Z0-9_]{2,})=(?:\\"((?:[^"\\\r\n]|\\.)+)\\"|"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"',;}\]\\][^\s"',;}\]]*))/gu;
const SENSITIVE_ENV_KEY_PATTERN = /(?:SECRET|TOKEN|KEY|PASSWORD|CREDENTIAL|AUTH|COOKIE)/iu;
const COMMON_ENV_VALUE_PATTERN =
  /^(?:true|false|null|undefined|yes|no|on|off|test|testing|dev|develop|development|prod|production|staging|local|debug|info|warn|warning|error|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/iu;
const MIN_GLOBAL_ENV_VALUE_LENGTH = 4;
const ENV_LABEL_SUFFIX_PATTERN = /^(.*)_(\d+)$/u;
const ENV_RULE_PREFIX = "env_value:";

interface EnvironmentEntry {
  readonly label: string;
  readonly sourceKey: string;
  readonly value: string;
  readonly assignmentOnly: boolean;
}

interface EnvironmentPattern {
  readonly pattern: RegExp;
  readonly replacement: string;
  readonly rule: string;
  readonly valueLength: number;
}

interface AssignmentRedaction {
  readonly text: string;
  readonly rules: readonly string[];
  readonly replacements: number;
}

export interface EnvironmentSanitization {
  readonly text: string;
  readonly rules: readonly string[];
  readonly replacements: number;
}

export function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function envPlaceholder(label: string): string {
  return `<env:${label}>`;
}

function envRule(label: string): string {
  return `${ENV_RULE_PREFIX}${label}`;
}

function isSensitiveEnvKey(key: string): boolean {
  return SENSITIVE_ENV_KEY_PATTERN.test(key);
}

function isGlobalEnvValue(value: string): boolean {
  return value.length >= MIN_GLOBAL_ENV_VALUE_LENGTH && !COMMON_ENV_VALUE_PATTERN.test(value);
}

function envSourceKey(label: string, environment: Readonly<Record<string, string>>): string {
  const match = ENV_LABEL_SUFFIX_PATTERN.exec(label);
  const base = match?.[1];
  const suffix = match?.[2];
  if (base === undefined || suffix === undefined || Number(suffix) < 2 || environment[base] === undefined) {
    return label;
  }
  return base;
}

function environmentEntries(environment: Readonly<Record<string, string>> | undefined): readonly EnvironmentEntry[] {
  if (environment === undefined) {
    return [];
  }
  const entries: EnvironmentEntry[] = [];
  for (const [label, value] of Object.entries(environment)) {
    if (value.length === 0 || !isSensitiveEnvKey(label)) {
      continue;
    }
    entries.push({
      label,
      sourceKey: envSourceKey(label, environment),
      value,
      assignmentOnly: !isGlobalEnvValue(value),
    });
  }
  return entries;
}

function globalEnvPatterns(entries: readonly EnvironmentEntry[]): readonly EnvironmentPattern[] {
  return entries
    .filter((entry) => !entry.assignmentOnly)
    .map((entry) => ({
      pattern: new RegExp(escapeRegExp(entry.value), "gu"),
      replacement: envPlaceholder(entry.label),
      rule: envRule(entry.label),
      valueLength: entry.value.length,
    }))
    .toSorted((left, right) => right.valueLength - left.valueLength);
}

function assignmentEntriesByKey(
  entries: readonly EnvironmentEntry[],
): ReadonlyMap<string, readonly EnvironmentEntry[]> {
  const grouped = new Map<string, readonly EnvironmentEntry[]>();
  for (const entry of entries) {
    if (!entry.assignmentOnly) {
      continue;
    }
    for (const lookupKey of [entry.label, entry.sourceKey]) {
      const key = lookupKey.toUpperCase();
      const candidates = grouped.get(key) ?? [];
      if (!candidates.includes(entry)) {
        grouped.set(key, [...candidates, entry]);
      }
    }
  }
  return grouped;
}

function assignmentQuote(input: {
  readonly escapedDouble: string | undefined;
  readonly doubleQuoted: string | undefined;
  readonly singleQuoted: string | undefined;
}): string {
  if (input.escapedDouble !== undefined) {
    return '\\"';
  }
  if (input.doubleQuoted !== undefined) {
    return '"';
  }
  if (input.singleQuoted !== undefined) {
    return "'";
  }
  return "";
}

function redactEnvironmentAssignments(input: {
  readonly text: string;
  readonly entries: readonly EnvironmentEntry[];
}): AssignmentRedaction {
  const entriesByKey = assignmentEntriesByKey(input.entries);
  if (entriesByKey.size === 0) {
    return { text: input.text, rules: [], replacements: 0 };
  }
  const matchedRules: string[] = [];
  let replacements = 0;
  const text = input.text.replaceAll(
    ENV_ASSIGNMENT_PATTERN,
    (
      match: string,
      key: string,
      escapedDouble: string | undefined,
      doubleQuoted: string | undefined,
      singleQuoted: string | undefined,
      bare: string | undefined,
    ): string => {
      const candidates = entriesByKey.get(key.toUpperCase());
      if (candidates === undefined) {
        return match;
      }
      const value = escapedDouble ?? doubleQuoted ?? singleQuoted ?? bare ?? "";
      const entry = candidates.find((candidate) => candidate.value === value);
      if (entry === undefined) {
        return match;
      }
      const quote = assignmentQuote({ escapedDouble, doubleQuoted, singleQuoted });
      replacements += 1;
      matchedRules.push(envRule(entry.label));
      return `${key}=${quote}${envPlaceholder(entry.label)}${quote}`;
    },
  );
  return { text, rules: [...new Set(matchedRules)], replacements };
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
    const value = match[2] ?? match[3] ?? match[4] ?? match[5] ?? "";
    if (key === undefined || !isSensitiveEnvKey(key) || value.length === 0) {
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
    if (!isSensitiveEnvKey(key) || value.length === 0) {
      continue;
    }
    recordEnvironmentValue(merged, key, value);
  }
  return merged;
}

function redactGlobalEnvironmentValues(input: {
  readonly text: string;
  readonly entries: readonly EnvironmentEntry[];
}): EnvironmentSanitization {
  const rules: string[] = [];
  let replacements = 0;
  let current = input.text;
  for (const item of globalEnvPatterns(input.entries)) {
    const matches = current.match(item.pattern);
    if (matches === null || matches.length === 0) {
      continue;
    }
    current = current.replaceAll(item.pattern, item.replacement);
    rules.push(item.rule);
    replacements += matches.length;
  }
  return { text: current, rules: [...new Set(rules)], replacements };
}

export function sanitizeEnvironmentValues(input: {
  readonly text: string;
  readonly environment: Readonly<Record<string, string>> | undefined;
}): EnvironmentSanitization {
  const entries = environmentEntries(input.environment);
  const global = redactGlobalEnvironmentValues({ text: input.text, entries });
  const assignments = redactEnvironmentAssignments({ text: global.text, entries });
  return {
    text: assignments.text,
    rules: [...new Set([...global.rules, ...assignments.rules])],
    replacements: global.replacements + assignments.replacements,
  };
}
