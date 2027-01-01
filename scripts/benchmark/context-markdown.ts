import type { Locale } from "./types.ts";

export const CONTEXT_EMPTY_MESSAGES: Readonly<Record<Locale, string>> = {
  es: "No hay reglas en la memoria para esta tarea.",
  "en-US": "There are no rules in memory for this task.",
};

const HEADING_PATTERN = /^## \[([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\] /u;

export interface ContextMarkdownParse {
  readonly ok: boolean;
  readonly ids: readonly string[];
  readonly headings_count: number;
  readonly abstention: boolean;
  readonly empty_sentinel: boolean;
  readonly error?: string;
}

export function parseContextIds(markdown: string, locale: Locale): ContextMarkdownParse {
  const ids: string[] = [];
  for (const line of markdown.split(/\r?\n/u)) {
    const match = HEADING_PATTERN.exec(line);
    if (match?.[1] !== undefined) {
      ids.push(match[1]);
    }
  }
  const emptySentinel = markdown.includes(CONTEXT_EMPTY_MESSAGES[locale]);
  if (ids.length > 0) {
    return { ok: true, ids, headings_count: ids.length, abstention: false, empty_sentinel: emptySentinel };
  }
  if (emptySentinel) {
    return { ok: true, ids: [], headings_count: 0, abstention: true, empty_sentinel: true };
  }
  return {
    ok: false,
    ids: [],
    headings_count: 0,
    abstention: false,
    empty_sentinel: false,
    error: "context_parse_error",
  };
}

export function sameIdSequence(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((value, index) => value === right[index]);
}
