import type { McpToolName } from "#core/mcp-contract.ts";
import { NormaError } from "#core/result.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS } from "#core/types.ts";
import { DEFAULT_PROPOSAL_ID, exampleForTool } from "#mcp/tool-examples.ts";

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
