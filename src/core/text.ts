import { STOPWORDS } from "#core/stopwords.ts";

export { STOPWORDS, STOPWORDS_EN, STOPWORDS_ES } from "#core/stopwords.ts";

const COMBINING_MARKS = /\p{M}/gu;
const TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;
const WHITESPACE_PATTERN = /\s+/gu;

const MIN_TOKEN_LENGTH = 2;
const MIN_PREFIX_LENGTH = 3;
const MAX_PREFIX_LENGTH_DIFFERENCE = 3;
const MIN_PLURAL_LENGTH = 5;
const MAX_SHORT_US_STEM_LENGTH = 3;
const SNIPPET_MAX_LENGTH = 180;
const ELLIPSIS = "…";

export const TOKEN_MATCH_WEIGHTS = {
  exact: 1,
  prefix: 0.6,
} as const;

export function normalizeText(text: string): string {
  return text.normalize("NFD").replaceAll(COMBINING_MARKS, "").toLowerCase();
}

function hasSpecialPluralEnding(stem: string): boolean {
  if (stem.endsWith("ion") || stem.endsWith("ss") || stem.endsWith("us")) {
    return true;
  }
  return stem.endsWith("x") || stem.endsWith("z") || stem.endsWith("ch") || stem.endsWith("sh");
}

export function reducePlural(token: string): string {
  if (token.length < MIN_PLURAL_LENGTH || !token.endsWith("s") || token.endsWith("ss")) {
    return token;
  }
  if (token.endsWith("ies")) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.endsWith("es")) {
    const stem = token.slice(0, -2);
    if (stem.endsWith("us") && stem.length <= MAX_SHORT_US_STEM_LENGTH) {
      return token.slice(0, -1);
    }
    if (hasSpecialPluralEnding(stem)) {
      return stem;
    }
  }
  return token.slice(0, -1);
}

function analyzeNormalizedToken(normalized: string): string | undefined {
  if (normalized.length < MIN_TOKEN_LENGTH || STOPWORDS.has(normalized)) {
    return undefined;
  }
  return reducePlural(normalized);
}

function analyzeToken(rawToken: string): string | undefined {
  return analyzeNormalizedToken(normalizeText(rawToken));
}

export function tokenize(text: string): readonly string[] {
  const normalized = normalizeText(text);
  const rawTokens = normalized.match(TOKEN_PATTERN) ?? [];
  const tokens: string[] = [];
  for (const rawToken of rawTokens) {
    const token = analyzeNormalizedToken(rawToken);
    if (token !== undefined) {
      tokens.push(token);
    }
  }
  return tokens;
}

export function tokenMatchWeight(queryToken: string, documentToken: string): number {
  if (queryToken.length === 0 || documentToken.length === 0) {
    return 0;
  }
  if (queryToken === documentToken) {
    return TOKEN_MATCH_WEIGHTS.exact;
  }
  const shorter = queryToken.length <= documentToken.length ? queryToken : documentToken;
  const longer = queryToken.length <= documentToken.length ? documentToken : queryToken;
  if (shorter.length < MIN_PREFIX_LENGTH || longer.length - shorter.length > MAX_PREFIX_LENGTH_DIFFERENCE) {
    return 0;
  }
  return longer.startsWith(shorter) ? TOKEN_MATCH_WEIGHTS.prefix : 0;
}

interface TokenSpan {
  readonly rawToken: string;
  readonly start: number;
  readonly length: number;
}

function collapseWhitespace(text: string): string {
  return text.replaceAll(WHITESPACE_PATTERN, " ").trim();
}

function matchesAnyQueryToken(token: string, queryTokens: readonly string[]): boolean {
  return queryTokens.some((queryToken) => tokenMatchWeight(queryToken, token) > 0);
}

function scanTokenSpans(text: string): readonly TokenSpan[] {
  const spans: TokenSpan[] = [];
  let codeUnitCursor = 0;
  let codePointCursor = 0;
  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const matchIndex = match.index;
    const rawToken = match[0];
    if (matchIndex > codeUnitCursor) {
      codePointCursor += Array.from(text.slice(codeUnitCursor, matchIndex)).length;
    }
    const tokenLength = Array.from(rawToken).length;
    spans.push({ rawToken, start: codePointCursor, length: tokenLength });
    codePointCursor += tokenLength;
    codeUnitCursor = matchIndex + rawToken.length;
  }
  return spans;
}

function findFirstSnippetMatch(collapsed: string, queryTokens: readonly string[]): TokenSpan | undefined {
  for (const span of scanTokenSpans(collapsed)) {
    const analyzed = analyzeToken(span.rawToken);
    if (analyzed === undefined || !matchesAnyQueryToken(analyzed, queryTokens)) {
      continue;
    }
    return span;
  }
  return undefined;
}

interface SnippetWindow {
  readonly start: number;
  readonly end: number;
}

function snippetWindow(totalLength: number, match: TokenSpan | undefined): SnippetWindow {
  if (match === undefined) {
    return { start: 0, end: Math.min(totalLength, SNIPPET_MAX_LENGTH) };
  }
  const margin = Math.max(0, Math.floor((SNIPPET_MAX_LENGTH - match.length) / 2));
  const start = Math.max(0, match.start - margin);
  const end = Math.min(totalLength, start + SNIPPET_MAX_LENGTH);
  return { start: Math.max(0, end - SNIPPET_MAX_LENGTH), end };
}

export function buildSnippet(body: string, queryTokens: readonly string[]): string {
  const collapsed = collapseWhitespace(body);
  if (collapsed === "") {
    return "";
  }
  const characters = Array.from(collapsed);
  if (characters.length <= SNIPPET_MAX_LENGTH) {
    return collapsed;
  }
  const match = findFirstSnippetMatch(collapsed, queryTokens);
  const window = snippetWindow(characters.length, match);
  const prefix = window.start > 0 ? ELLIPSIS : "";
  const suffix = window.end < characters.length ? ELLIPSIS : "";
  const text = characters.slice(window.start, window.end).join("").trim();
  return `${prefix}${text}${suffix}`;
}
