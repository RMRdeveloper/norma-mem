import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { z } from "zod";

import type { McpToolName } from "#core/mcp-contract.ts";
import { NormaError } from "#core/result.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, VALIDATION_REASONS } from "#core/types.ts";
import { describeScalar, isRecord, relationError, validationError } from "#core/validation.ts";
import { formatError, type Locale } from "#i18n/index.ts";
import type { ToolPayload } from "#mcp/types.ts";

const TOOL_EXAMPLES: Readonly<Record<McpToolName, string>> = {
  norma_init_project: '{"locale":"es","agents":true}',
  norma_context: '{"task":"descuentos manuales por pedido","limit":5}',
  norma_search_rules: '{"query":"descuento manual","limit":5,"include_deprecated":false}',
  norma_get_rule: '{"rule_id":"REG-FAC-001"}',
  norma_list_rules: '{"status":"active","limit":50}',
  norma_propose_change:
    '{"kind":"create","rule_id":"REG-DESC-001","title":"Descuento máximo","owner":"Ventas","body":"El descuento manual no supera el 15 % del subtotal"}',
  norma_review_proposal: '{"proposal_id":"P-0001"}',
  norma_list_proposals: '{"status":"pending","limit":20}',
  norma_approve_proposal:
    '{"proposal_id":"P-0001","approved_by":"Ana Pérez","review_token":"<review_token>","confirm":true}',
  norma_reject_proposal:
    '{"proposal_id":"P-0001","rejected_by":"Ana Pérez","review_token":"<review_token>","confirm":true}',
  norma_check: "{}",
};

export function exampleForTool(tool: McpToolName, proposalId = "P-0001"): string {
  if (tool === "norma_approve_proposal") {
    return `{"proposal_id":"${proposalId}","approved_by":"Ana Pérez","review_token":"<review_token>","confirm":true}`;
  }
  if (tool === "norma_reject_proposal") {
    return `{"proposal_id":"${proposalId}","rejected_by":"Ana Pérez","review_token":"<review_token>","confirm":true}`;
  }
  return TOOL_EXAMPLES[tool];
}

function isDecisionTool(tool: McpToolName): boolean {
  return tool === "norma_approve_proposal" || tool === "norma_reject_proposal";
}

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

function readProposalId(rawArgs: unknown): string {
  if (!isRecord(rawArgs)) {
    return "P-0001";
  }
  const value = rawArgs["proposal_id"];
  return typeof value === "string" && value !== "" ? value : "P-0001";
}

function guidanceParams(tool: McpToolName, proposalId?: string): Readonly<Record<string, string>> {
  return {
    [ERROR_PARAM_KEYS.tool]: tool,
    [ERROR_PARAM_KEYS.example]: exampleForTool(tool, proposalId),
  };
}

function revisionError(tool: McpToolName, rawArgs: unknown): NormaError {
  return new NormaError(ERROR_CODES.revisionRequired, {
    [ERROR_PARAM_KEYS.proposalId]: readProposalId(rawArgs),
    [ERROR_PARAM_KEYS.reason]: "missing_or_invalid",
    ...guidanceParams(tool, readProposalId(rawArgs)),
  });
}

function confirmationError(tool: McpToolName, rawArgs: unknown): NormaError {
  return new NormaError(ERROR_CODES.confirmationRequired, guidanceParams(tool, readProposalId(rawArgs)));
}

function relationSchemaError(tool: McpToolName, issue: z.ZodError["issues"][number], rawArgs: unknown): NormaError {
  const [, index, key] = issue.path;
  const params = guidanceParams(tool);
  if (issue.path.length === 1) {
    return relationError(VALIDATION_REASONS.relationsNotList, params);
  }
  if (key === "type") {
    const value = readRelationValue(rawArgs, index, "type") ?? "";
    return relationError(VALIDATION_REASONS.unsupportedRelationType, {
      [ERROR_PARAM_KEYS.value]: value,
      ...params,
    });
  }
  if (key === "target") {
    const target = readRelationValue(rawArgs, index, "target") ?? "";
    return relationError(VALIDATION_REASONS.invalidRelationTarget, {
      [ERROR_PARAM_KEYS.target]: target,
      ...params,
    });
  }
  return relationError(VALIDATION_REASONS.invalidRelationItem, params);
}

function issueFieldName(issue: z.ZodError["issues"][number]): string {
  const [head] = issue.path;
  if (typeof head === "string" && head !== "") {
    return head;
  }
  if (issue.code === "unrecognized_keys" && issue.keys.length > 0) {
    return issue.keys[0] ?? "";
  }
  return "";
}

export function mapSchemaError(error: z.ZodError, rawArgs: unknown, tool: McpToolName): NormaError {
  const issues = error.issues;
  if (issues.length === 0) {
    return validationError(VALIDATION_REASONS.invalidField, guidanceParams(tool));
  }
  if (isDecisionTool(tool)) {
    if (issues.some((issue) => issue.path[0] === "review_token")) {
      return revisionError(tool, rawArgs);
    }
    if (issues.some((issue) => issue.path[0] === "confirm")) {
      return confirmationError(tool, rawArgs);
    }
  }
  const issue = issues[0];
  if (issue === undefined) {
    return validationError(VALIDATION_REASONS.invalidField, guidanceParams(tool));
  }
  if (issue.path[0] === "relations") {
    return relationSchemaError(tool, issue, rawArgs);
  }
  const field = issueFieldName(issue);
  const params = { ...guidanceParams(tool), ...(field === "" ? {} : { [ERROR_PARAM_KEYS.field]: field }) };
  return validationError(VALIDATION_REASONS.invalidField, params);
}

export function enrichMcpError(error: NormaError, tool: McpToolName): NormaError {
  if (error.params[ERROR_PARAM_KEYS.tool] !== undefined || error.code === ERROR_CODES.internal) {
    return error;
  }
  const proposalId = error.params[ERROR_PARAM_KEYS.proposalId];
  const dynamicGuidance = guidanceParams(tool, typeof proposalId === "string" ? proposalId : undefined);
  return new NormaError(
    error.code,
    {
      ...error.params,
      ...dynamicGuidance,
      ...(error.params[ERROR_PARAM_KEYS.example] === undefined
        ? {}
        : { [ERROR_PARAM_KEYS.example]: error.params[ERROR_PARAM_KEYS.example] }),
    },
    { cause: error },
  );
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
