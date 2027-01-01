export interface ValidationIssue {
  readonly file: string;
  readonly path: string;
  readonly message: string;
}

export interface ValidationOutput {
  readonly errors: readonly ValidationIssue[];
  readonly counts: Readonly<Record<string, number>>;
}

export interface MutableValidation {
  readonly errors: ValidationIssue[];
  readonly counts: Record<string, number>;
}

export function createValidation(): MutableValidation {
  return { errors: [], counts: {} };
}

export function addError(target: MutableValidation, file: string, path: string, message: string): void {
  target.errors.push({ file, path, message });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function isHex64(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
}

export function countWords(text: string): number {
  return text.trim() === "" ? 0 : text.trim().split(/\s+/u).length;
}

export function normalizeForCheck(text: string): string {
  return text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();
}

export function containsProposalIdLiteral(text: string): boolean {
  return /\bP-\d{4,}\b/u.test(text);
}

export function countPattern(text: string, pattern: RegExp): number {
  const matches = text.match(pattern);
  return matches === null ? 0 : matches.length;
}

export function expectUnique<T>(items: readonly T[], keyOf: (item: T) => string): readonly string[] {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const item of items) {
    const key = keyOf(item);
    if (seen.has(key)) {
      duplicates.push(key);
    }
    seen.add(key);
  }
  return duplicates;
}
