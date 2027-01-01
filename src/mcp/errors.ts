import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { z } from "zod";

import { NormaError } from "#core/result.ts";
import { ERROR_PARAM_KEYS, VALIDATION_REASONS } from "#core/types.ts";
import { describeScalar, isRecord, relationError, validationError } from "#core/validation.ts";
import { formatError, type Locale } from "#i18n/index.ts";
import type { ToolPayload } from "#mcp/types.ts";

function readRelationValue(rawArgs: unknown, index: unknown, key: string): string | undefined {
  if (!isRecord(rawArgs) || !Array.isArray(rawArgs["relations"]) || typeof index !== "number") {
    return undefined;
  }
  const relation: unknown = rawArgs["relations"][index];
  if (!isRecord(relation)) {
    return undefined;
  }
  const value = relation[key];
  if (value === undefined) {
    return undefined;
  }
  return typeof value === "string" ? value : describeScalar(value);
}

export function mapSchemaError(error: z.ZodError, rawArgs: unknown): NormaError {
  const issue = error.issues[0];
  if (issue === undefined) {
    return validationError(VALIDATION_REASONS.invalidField);
  }
  const [head, index, key] = issue.path;
  if (head === "relations") {
    if (issue.path.length === 1) {
      return relationError(VALIDATION_REASONS.relationsNotList);
    }
    if (key === "type") {
      const value = readRelationValue(rawArgs, index, "type") ?? "";
      return relationError(VALIDATION_REASONS.unsupportedRelationType, { [ERROR_PARAM_KEYS.value]: value });
    }
    return relationError(VALIDATION_REASONS.invalidRelationItem);
  }
  if (typeof head !== "string" || head === "") {
    return validationError(VALIDATION_REASONS.invalidField);
  }
  return validationError(VALIDATION_REASONS.invalidField, { [ERROR_PARAM_KEYS.field]: head });
}

export function toMcpErrorResult(locale: Locale, error: NormaError): CallToolResult {
  return {
    content: [{ type: "text", text: formatError(locale, error) }],
    isError: true,
  };
}

export function toMcpSuccessResult(payload: ToolPayload): CallToolResult {
  const text = payload.kind === "text" ? payload.text : JSON.stringify(payload.value, null, 2);
  return {
    content: [{ type: "text", text }],
    isError: false,
  };
}
