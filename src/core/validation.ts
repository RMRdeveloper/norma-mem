import { NormaError, err, ok, type Result } from "#core/result.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  LIMITS,
  VALIDATION_REASONS,
  type ErrorParams,
  type ValidationReason,
} from "#core/types.ts";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/u;
const ISO_TIMESTAMP_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/u;

interface ZodIssueLike {
  readonly path: readonly PropertyKey[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function describeScalar(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return String(value);
  }
  return typeof value;
}

export function validationError(reason: ValidationReason, params: ErrorParams = {}): NormaError {
  return new NormaError(ERROR_CODES.validation, { [ERROR_PARAM_KEYS.reason]: reason, ...params });
}

export function fieldError(field: string, reason: ValidationReason): NormaError {
  return validationError(reason, { [ERROR_PARAM_KEYS.field]: field });
}

export function relationError(reason: ValidationReason, params: ErrorParams = {}): NormaError {
  return new NormaError(ERROR_CODES.invalidRelation, { [ERROR_PARAM_KEYS.reason]: reason, ...params });
}

export function zodValidationError(issues: readonly ZodIssueLike[]): NormaError {
  const issue = issues[0];
  if (issue === undefined) {
    return validationError(VALIDATION_REASONS.invalidField);
  }
  const firstPath = issue.path[0];
  if (typeof firstPath !== "string" || firstPath === "") {
    return validationError(VALIDATION_REASONS.invalidField);
  }
  return fieldError(firstPath, VALIDATION_REASONS.invalidField);
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  return isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function isValidUtcTimestamp(value: string): boolean {
  const match = ISO_TIMESTAMP_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  if (!isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) {
    return false;
  }
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  return hour <= 23 && minute <= 59 && second <= 59;
}

export function validateRequiredText(field: string, value: string, maxLength: number): NormaError | undefined {
  if (value.trim().length === 0) {
    return fieldError(field, VALIDATION_REASONS.empty);
  }
  if (value.length > maxLength) {
    return fieldError(field, VALIDATION_REASONS.tooLong);
  }
  return undefined;
}

export function validateMaxLength(field: string, value: string, maxLength: number): NormaError | undefined {
  if (value.length > maxLength) {
    return fieldError(field, VALIDATION_REASONS.tooLong);
  }
  return undefined;
}

export function normalizeLabels(
  rawLabels: readonly string[],
  field: string,
  maxItems: number,
): Result<readonly string[]> {
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const entry of rawLabels) {
    const trimmed = entry.trim();
    if (trimmed === "") {
      continue;
    }
    if (trimmed.length > LIMITS.maxLabelLength) {
      return err(fieldError(field, VALIDATION_REASONS.tooLong));
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    normalized.push(trimmed);
  }
  if (normalized.length > maxItems) {
    return err(fieldError(field, VALIDATION_REASONS.tooManyItems));
  }
  return ok(normalized);
}

export function optionalField<T>(key: string, value: T | undefined): Readonly<Record<string, unknown>> {
  if (value === undefined) {
    return {};
  }
  return { [key]: value };
}

function compareKeys(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function orderedExtraEntries(
  extra: Readonly<Record<string, unknown>>,
  knownFields: ReadonlySet<string>,
): readonly [string, unknown][] {
  return Object.entries(extra)
    .filter(([key]) => !knownFields.has(key))
    .toSorted(([left], [right]) => compareKeys(left, right));
}

export function collectExtraFields(
  raw: Readonly<Record<string, unknown>>,
  knownFields: ReadonlySet<string>,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(orderedExtraEntries(raw, knownFields));
}

export function withExtraFields(
  frontmatter: Record<string, unknown>,
  extra: Readonly<Record<string, unknown>>,
  knownFields: ReadonlySet<string>,
): Record<string, unknown> {
  return Object.fromEntries([...Object.entries(frontmatter), ...orderedExtraEntries(extra, knownFields)]);
}
