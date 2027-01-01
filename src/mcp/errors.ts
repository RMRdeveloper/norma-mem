import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import type { McpToolName } from "#core/mcp-contract.ts";
import { NormaError } from "#core/result.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS } from "#core/types.ts";
import { formatError, type Locale } from "#i18n/index.ts";
import { DEFAULT_PROPOSAL_ID, exampleForTool } from "#mcp/tool-examples.ts";
import type { ToolPayload } from "#mcp/types.ts";

export function revisionRequiredError(tool: McpToolName, proposalId = DEFAULT_PROPOSAL_ID): NormaError {
  return new NormaError(ERROR_CODES.revisionRequired, {
    [ERROR_PARAM_KEYS.proposalId]: proposalId,
    [ERROR_PARAM_KEYS.tool]: tool,
    [ERROR_PARAM_KEYS.example]: exampleForTool(tool, proposalId),
  });
}

export function confirmationRequiredError(tool: McpToolName, proposalId = DEFAULT_PROPOSAL_ID): NormaError {
  return new NormaError(ERROR_CODES.confirmationRequired, {
    [ERROR_PARAM_KEYS.tool]: tool,
    [ERROR_PARAM_KEYS.example]: exampleForTool(tool, proposalId),
  });
}

export function enrichMcpError(error: NormaError, tool: McpToolName): NormaError {
  if (error.params[ERROR_PARAM_KEYS.tool] !== undefined || error.code === ERROR_CODES.internal) {
    return error;
  }
  const proposalId = error.params[ERROR_PARAM_KEYS.proposalId];
  const example =
    error.params[ERROR_PARAM_KEYS.example] ??
    exampleForTool(tool, typeof proposalId === "string" ? proposalId : undefined);
  return new NormaError(
    error.code,
    {
      ...error.params,
      [ERROR_PARAM_KEYS.tool]: tool,
      [ERROR_PARAM_KEYS.example]: example,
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
