import { Document, isMap, isScalar, isSeq, parse } from "yaml";

import { err, NormaError, ok, type Result } from "#core/result.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, VALIDATION_REASONS, type ValidationReason } from "#core/types.ts";

const BOM = "\uFEFF";
const FRONTMATTER_DELIMITER = "---";
const DATE_LIKE_VALUE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/u;
const LEADING_BLANK_LINES = /^(?:[ \t]*\n)+/u;
const TRAILING_NEWLINES = /\n+$/u;

export interface FrontmatterDocument {
  readonly data: Readonly<Record<string, unknown>>;
  readonly body: string;
}

function frontmatterError(reason: ValidationReason, cause?: unknown): NormaError {
  const options = cause === undefined ? undefined : { cause };
  return new NormaError(ERROR_CODES.validation, { [ERROR_PARAM_KEYS.reason]: reason }, options);
}

export function normalizeNewlines(text: string): string {
  const withoutBom = text.startsWith(BOM) ? text.slice(BOM.length) : text;
  return withoutBom.replaceAll(/\r\n?/gu, "\n");
}

export function normalizeBody(body: string): string {
  const normalized = normalizeNewlines(body);
  return normalized.replace(LEADING_BLANK_LINES, "").replace(TRAILING_NEWLINES, "");
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function quoteDateScalars(node: unknown): void {
  if (isScalar(node)) {
    if (typeof node.value === "string" && DATE_LIKE_VALUE.test(node.value)) {
      node.type = "QUOTE_DOUBLE";
    }
    return;
  }
  if (isMap(node)) {
    for (const pair of node.items) {
      quoteDateScalars(pair.value);
    }
    return;
  }
  if (isSeq(node)) {
    for (const item of node.items) {
      quoteDateScalars(item);
    }
  }
}

export function parseFrontmatter(source: string): Result<FrontmatterDocument> {
  const normalized = normalizeNewlines(source);
  const lines = normalized.split("\n");
  if (lines[0] !== FRONTMATTER_DELIMITER) {
    return err(frontmatterError(VALIDATION_REASONS.missingFrontmatter));
  }

  const closingIndex = lines.findIndex((line, index) => index > 0 && line === FRONTMATTER_DELIMITER);
  if (closingIndex === -1) {
    return err(frontmatterError(VALIDATION_REASONS.unterminatedFrontmatter));
  }

  const yamlSource = lines.slice(1, closingIndex).join("\n");
  const rawBody = lines.slice(closingIndex + 1).join("\n");

  let parsed: unknown;
  try {
    parsed = parse(yamlSource);
  } catch (error) {
    return err(frontmatterError(VALIDATION_REASONS.invalidYaml, error));
  }

  if (!isMapping(parsed)) {
    return err(frontmatterError(VALIDATION_REASONS.invalidFrontmatter));
  }

  const data = Object.fromEntries(Object.entries(parsed));
  return ok({ data, body: normalizeBody(rawBody) });
}

export function serializeFrontmatter(data: Readonly<Record<string, unknown>>, body: string): string {
  const document = new Document(data);
  if (document.contents !== null) {
    quoteDateScalars(document.contents);
  }
  const yamlText = document.toString({ lineWidth: 0, indent: 2 }).replace(TRAILING_NEWLINES, "");
  const normalizedBody = normalizeBody(body);
  const header = `${FRONTMATTER_DELIMITER}\n${yamlText}\n${FRONTMATTER_DELIMITER}\n`;
  if (normalizedBody === "") {
    return header;
  }
  return `${header}\n${normalizedBody}\n`;
}
