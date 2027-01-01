import { sha256Text } from "./files.ts";

export const DEFAULT_LEXICAL_CONSTANTS = {
  MIN_TOKEN_LENGTH: 2,
  MIN_PREFIX_LENGTH: 3,
  MAX_PREFIX_LENGTH_DIFFERENCE: 3,
  MIN_PLURAL_LENGTH: 5,
  MAX_SHORT_US_STEM_LENGTH: 3,
} as const;

export interface LexicalConstants {
  readonly MIN_TOKEN_LENGTH: number;
  readonly MIN_PREFIX_LENGTH: number;
  readonly MAX_PREFIX_LENGTH_DIFFERENCE: number;
  readonly MIN_PLURAL_LENGTH: number;
  readonly MAX_SHORT_US_STEM_LENGTH: number;
}

export interface LexicalSpecData {
  readonly schema_version: number;
  readonly constants: LexicalConstants;
  readonly stopwords_es: readonly string[];
  readonly stopwords_en: readonly string[];
  readonly source_sha256: Readonly<Record<string, string>>;
  readonly spec_sha256: string;
}

const COMBINING_MARKS = /\p{M}/gu;
const TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;
const TOKEN_MATCH_WEIGHTS = {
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

export function reducePlural(token: string, constants: LexicalConstants = DEFAULT_LEXICAL_CONSTANTS): string {
  if (token.length < constants.MIN_PLURAL_LENGTH || !token.endsWith("s") || token.endsWith("ss")) {
    return token;
  }
  if (token.endsWith("ies")) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.endsWith("es")) {
    const stem = token.slice(0, -2);
    if (stem.endsWith("us") && stem.length <= constants.MAX_SHORT_US_STEM_LENGTH) {
      return token.slice(0, -1);
    }
    if (hasSpecialPluralEnding(stem)) {
      return stem;
    }
  }
  return token.slice(0, -1);
}

function analyzeNormalizedToken(
  normalized: string,
  stopwords: ReadonlySet<string>,
  constants: LexicalConstants,
): string | undefined {
  if (normalized.length < constants.MIN_TOKEN_LENGTH || stopwords.has(normalized)) {
    return undefined;
  }
  return reducePlural(normalized, constants);
}

export function tokenize(
  text: string,
  stopwords: ReadonlySet<string>,
  constants: LexicalConstants = DEFAULT_LEXICAL_CONSTANTS,
): readonly string[] {
  const normalized = normalizeText(text);
  const rawTokens = normalized.match(TOKEN_PATTERN) ?? [];
  const tokens: string[] = [];
  for (const rawToken of rawTokens) {
    const token = analyzeNormalizedToken(rawToken, stopwords, constants);
    if (token !== undefined) {
      tokens.push(token);
    }
  }
  return tokens;
}

export function tokenMatchWeight(
  queryToken: string,
  documentToken: string,
  constants: LexicalConstants = DEFAULT_LEXICAL_CONSTANTS,
): number {
  if (queryToken.length === 0 || documentToken.length === 0) {
    return 0;
  }
  if (queryToken === documentToken) {
    return TOKEN_MATCH_WEIGHTS.exact;
  }
  const shorter = queryToken.length <= documentToken.length ? queryToken : documentToken;
  const longer = queryToken.length <= documentToken.length ? documentToken : queryToken;
  if (
    shorter.length < constants.MIN_PREFIX_LENGTH ||
    longer.length - shorter.length > constants.MAX_PREFIX_LENGTH_DIFFERENCE
  ) {
    return 0;
  }
  return longer.startsWith(shorter) ? TOKEN_MATCH_WEIGHTS.prefix : 0;
}

export function buildStopwordSet(spec: Pick<LexicalSpecData, "stopwords_es" | "stopwords_en">): ReadonlySet<string> {
  return new Set([...spec.stopwords_es, ...spec.stopwords_en]);
}

export function specConstants(spec: Pick<LexicalSpecData, "constants">): LexicalConstants {
  return spec.constants;
}

export function canonicalSpecChecksum(spec: Omit<LexicalSpecData, "spec_sha256">): string {
  const canonical = {
    schema_version: spec.schema_version,
    constants: spec.constants,
    stopwords_es: spec.stopwords_es,
    stopwords_en: spec.stopwords_en,
    source_sha256: spec.source_sha256,
  };
  return sha256Text(`${JSON.stringify(canonical, null, 2)}\n`);
}

export function collectRuleTokens(
  fields: readonly string[],
  stopwords: ReadonlySet<string>,
  constants: LexicalConstants = DEFAULT_LEXICAL_CONSTANTS,
): readonly string[] {
  const tokens = new Set<string>();
  for (const field of fields) {
    for (const token of tokenize(field, stopwords, constants)) {
      tokens.add(token);
    }
  }
  return [...tokens].toSorted();
}
