export const PROPOSAL_LANGUAGE_WARNING_CODES = {
  codeBlock: "code_block",
  url: "url",
  httpRoute: "http_route",
  filePath: "file_path",
  identifier: "identifier",
  technicalTerm: "technical_term",
} as const;

export type ProposalLanguageWarningCode =
  (typeof PROPOSAL_LANGUAGE_WARNING_CODES)[keyof typeof PROPOSAL_LANGUAGE_WARNING_CODES];

export const PROPOSAL_LANGUAGE_FIELDS = ["title", "body", "rationale"] as const;

export type ProposalLanguageField = (typeof PROPOSAL_LANGUAGE_FIELDS)[number];

export interface ProposalLanguageInput {
  readonly title?: string | undefined;
  readonly body?: string | undefined;
  readonly rationale?: string | undefined;
}

export interface ProposalLanguageWarning {
  readonly code: ProposalLanguageWarningCode;
  readonly field: ProposalLanguageField;
  readonly term: string;
}

const ES_TECHNICAL_TERMS_SOURCE = `
backend|backends|base de datos|bases de datos|commit|commits|
compilación|compilaciones|compilar|deploy|desplegar|despliegue|despliegues|
endpoint|endpoints|expresión regular|expresiones regulares|flag|flags|framework|frameworks|
frontend|frontends|middleware|middlewares|microservicio|microservicios|
migración|migraciones|payload|payloads|refactor|refactorizar|refactorización|regex|schema|schemas|
sql|timeout|timeouts|webhook|webhooks
`;

const EN_TECHNICAL_TERMS_SOURCE = `
backend|backends|back-end|back-ends|commit|commits|committed|committing|
compilation|compile|compiled|compiles|compiling|database|databases|deploy|deployed|
deploying|deployment|deployments|deploys|endpoint|endpoints|flag|flags|foreign key|foreign keys|
framework|frameworks|frontend|frontends|front-end|front-ends|middleware|middlewares|
microservice|microservices|migration|migrations|payload|payloads|primary key|primary keys|refactor|
refactored|refactoring|refactors|regex|regular expression|regular expressions|schema|schemas|sql|
timeout|timeouts|webhook|webhooks
`;

function parseTerms(source: string): readonly string[] {
  return source
    .split("|")
    .map((term) => term.trim())
    .filter((term) => term !== "");
}

export const PROPOSAL_LANGUAGE_DICTIONARIES = {
  es: parseTerms(ES_TECHNICAL_TERMS_SOURCE),
  en: parseTerms(EN_TECHNICAL_TERMS_SOURCE),
} as const;

const MAX_CODE_BLOCK_TERM_LENGTH = 120;
const MIN_IDENTIFIER_LENGTH = 4;
const CODE_BLOCK_PRIORITY = 0;
const URL_PRIORITY = 1;
const HTTP_ROUTE_PRIORITY = 2;
const FILE_PATH_PRIORITY = 3;
const IDENTIFIER_PRIORITY = 4;
const TECHNICAL_TERM_PRIORITY = 5;
const FILE_EXTENSION_SOURCE =
  "tsx?|jsx?|mjs|cjs|json|mdx?|ya?ml|toml|ini|cfg|conf|env|lock|sql|py|rb|go|rs|java|kts?|php|cs|cpp|cc|cxx|hpp|h|css|scss|sass|less|html?|vue|svelte|astro|sh|bash|zsh|ps1|bat|cmd|xml|proto|graphql|gql";
const SNAKE_CASE_SOURCE = "[a-z][a-z0-9]*(?:_[a-z0-9]+)+";
const CAMEL_CASE_SOURCE = "[a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+";
const PASCAL_CASE_SOURCE = "[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+";

interface InternalWarning extends ProposalLanguageWarning {
  readonly position: number;
  readonly priority: number;
}

interface WarningCollector {
  readonly seen: Set<string>;
  readonly warnings: InternalWarning[];
}

interface ScanOptions {
  readonly code: ProposalLanguageWarningCode;
  readonly priority: number;
  readonly transform?: (term: string) => string;
  readonly accept?: (term: string) => boolean;
}

function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function compareTerms(left: string, right: string): number {
  if (left.length !== right.length) {
    return right.length - left.length;
  }
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
}

function termSource(term: string): string {
  return term
    .split(" ")
    .map((part) => escapeRegExp(part))
    .join("\\s+");
}

const ALL_TECHNICAL_TERMS = [
  ...new Set([...PROPOSAL_LANGUAGE_DICTIONARIES.es, ...PROPOSAL_LANGUAGE_DICTIONARIES.en]),
].toSorted(compareTerms);
const TECHNICAL_TERM_SOURCE = ALL_TECHNICAL_TERMS.map((term) => termSource(term)).join("|");

function codeBlockPattern(): RegExp {
  return /(?:```|~~~)[\s\S]*?(?:(?:```|~~~)|$)/gu;
}

function urlPattern(): RegExp {
  return /(?<![\p{L}\p{N}_])(?:https?|ftp):\/\/[^\s<>"'`]+/giu;
}

function httpRoutePattern(): RegExp {
  return /(?<![\p{L}\p{N}_])(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)[ \t]+\/[A-Za-z0-9_./{}:-]*/gu;
}

function filePathPattern(): RegExp {
  const extensionPath = `(?:[\\p{L}\\p{N}_.-]+[\\/\\\\])+[\\p{L}\\p{N}_.-]+\\.(?:${FILE_EXTENSION_SOURCE})`;
  const bareFile = `[\\p{L}\\p{N}_-]+\\.(?:${FILE_EXTENSION_SOURCE})`;
  const dotFile = "\\.[A-Za-z][\\p{L}\\p{N}_-]*";
  const rootPath = `(?:src|app|lib|core|test|tests|docs|scripts|config|packages|norma)[\\/\\\\][\\p{L}\\p{N}_.\\/\\\\-]+`;
  const relativePath = "\\.{1,2}[\\/\\\\][\\p{L}\\p{N}_.\\/\\\\-]+";
  const windowsPath = "[A-Za-z]:\\\\[\\p{L}\\p{N}_.\\\\-]+";
  const source = [extensionPath, bareFile, dotFile, rootPath, relativePath, windowsPath].join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`, "giu");
}

function identifierPattern(): RegExp {
  const source = [SNAKE_CASE_SOURCE, CAMEL_CASE_SOURCE, PASCAL_CASE_SOURCE].join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`, "gu");
}

function technicalTermPattern(): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${TECHNICAL_TERM_SOURCE})(?![\\p{L}\\p{N}_-])`, "giu");
}

function excerpt(text: string): string {
  const collapsed = text.replaceAll(/\s+/gu, " ").trim();
  const characters = Array.from(collapsed);
  if (characters.length <= MAX_CODE_BLOCK_TERM_LENGTH) {
    return collapsed;
  }
  return `${characters.slice(0, MAX_CODE_BLOCK_TERM_LENGTH).join("")}…`;
}

function normalizeUrl(term: string): string {
  return term.replace(/[.,;:!?)\]]+$/u, "");
}

function addWarning(
  collector: WarningCollector,
  field: ProposalLanguageField,
  code: ProposalLanguageWarningCode,
  term: string,
  position: number,
  priority: number,
): void {
  if (term === "") {
    return;
  }
  const key = `${field}\u0000${code}\u0000${term.toLowerCase()}`;
  if (collector.seen.has(key)) {
    return;
  }
  collector.seen.add(key);
  collector.warnings.push({ code, field, term, position, priority });
}

function scanAndMask(
  collector: WarningCollector,
  field: ProposalLanguageField,
  value: string,
  pattern: RegExp,
  options: ScanOptions,
): string {
  let masked = "";
  let lastIndex = 0;
  let matched = false;
  for (const match of value.matchAll(pattern)) {
    const text = match[0];
    const index = match.index ?? 0;
    if (options.accept === undefined || options.accept(text)) {
      const term = options.transform === undefined ? text : options.transform(text);
      addWarning(collector, field, options.code, term, index, options.priority);
    }
    masked += value.slice(lastIndex, index) + " ".repeat(text.length);
    lastIndex = index + text.length;
    matched = true;
  }
  return matched ? masked + value.slice(lastIndex) : value;
}

function scanField(collector: WarningCollector, field: ProposalLanguageField, value: string): void {
  let remaining = value;
  remaining = scanAndMask(collector, field, remaining, codeBlockPattern(), {
    code: PROPOSAL_LANGUAGE_WARNING_CODES.codeBlock,
    priority: CODE_BLOCK_PRIORITY,
    transform: excerpt,
  });
  remaining = scanAndMask(collector, field, remaining, urlPattern(), {
    code: PROPOSAL_LANGUAGE_WARNING_CODES.url,
    priority: URL_PRIORITY,
    transform: normalizeUrl,
  });
  remaining = scanAndMask(collector, field, remaining, httpRoutePattern(), {
    code: PROPOSAL_LANGUAGE_WARNING_CODES.httpRoute,
    priority: HTTP_ROUTE_PRIORITY,
  });
  remaining = scanAndMask(collector, field, remaining, filePathPattern(), {
    code: PROPOSAL_LANGUAGE_WARNING_CODES.filePath,
    priority: FILE_PATH_PRIORITY,
  });
  remaining = scanAndMask(collector, field, remaining, identifierPattern(), {
    code: PROPOSAL_LANGUAGE_WARNING_CODES.identifier,
    priority: IDENTIFIER_PRIORITY,
    accept: (term) => term.length >= MIN_IDENTIFIER_LENGTH,
  });
  scanAndMask(collector, field, remaining, technicalTermPattern(), {
    code: PROPOSAL_LANGUAGE_WARNING_CODES.technicalTerm,
    priority: TECHNICAL_TERM_PRIORITY,
  });
}

function fieldOrder(field: ProposalLanguageField): number {
  return PROPOSAL_LANGUAGE_FIELDS.indexOf(field);
}

function compareWarnings(left: InternalWarning, right: InternalWarning): number {
  const fieldDifference = fieldOrder(left.field) - fieldOrder(right.field);
  if (fieldDifference !== 0) {
    return fieldDifference;
  }
  if (left.position !== right.position) {
    return left.position - right.position;
  }
  return left.priority - right.priority;
}

export function detectProposalLanguageWarnings(input: ProposalLanguageInput): readonly ProposalLanguageWarning[] {
  const collector: WarningCollector = { seen: new Set<string>(), warnings: [] };
  for (const field of PROPOSAL_LANGUAGE_FIELDS) {
    const value = input[field];
    if (value !== undefined && value.trim() !== "") {
      scanField(collector, field, value);
    }
  }
  return collector.warnings.toSorted(compareWarnings).map(({ code, field, term }) => ({ code, field, term }));
}
