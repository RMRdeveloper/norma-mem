import type { McpToolDefinition } from "#mcp/definition.ts";
import { approveProposalTool, rejectProposalTool } from "#mcp/tools/decisions.ts";
import { initProjectTool } from "#mcp/tools/init.ts";
import { listProposalsTool, proposeChangeTool, reviewProposalTool } from "#mcp/tools/proposals.ts";
import { checkTool, contextTool, getTool, listRulesTool, searchTool } from "#mcp/tools/query.ts";

export const MCP_TOOL_DEFINITIONS: readonly McpToolDefinition[] = [
  initProjectTool,
  contextTool,
  searchTool,
  getTool,
  listRulesTool,
  listProposalsTool,
  reviewProposalTool,
  proposeChangeTool,
  approveProposalTool,
  rejectProposalTool,
  checkTool,
];
