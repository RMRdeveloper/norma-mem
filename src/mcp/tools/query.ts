import { runCheck } from "#core/check.ts";
import { buildContext } from "#core/context.ts";
import { MCP_TOOL_LIMITS } from "#core/mcp-contract.ts";
import { getRule, listRules, searchWorkspace } from "#core/queries.ts";
import { ok } from "#core/result.ts";
import { defineTool, type McpToolDefinition } from "#mcp/definition.ts";
import { checkSchema, contextSchema, getSchema, listRulesSchema, searchSchema } from "#mcp/schemas.ts";
import { checkReportToMcpJson, ruleSummaryToMcpJson, ruleToMcpJson, searchHitToMcpJson } from "#mcp/views.ts";

export const contextTool: McpToolDefinition = defineTool("context", contextSchema, (context, args) => {
  const described = buildContext(context.paths, {
    task: args.task,
    limit: args.limit ?? MCP_TOOL_LIMITS.contextDefault,
    messages: context.messages.context,
  });
  if (!described.ok) {
    return described;
  }
  return ok({ kind: "text", text: described.value.markdown });
});

export const searchTool: McpToolDefinition = defineTool("search", searchSchema, (context, args) => {
  const described = searchWorkspace(context.paths, args.query, {
    limit: args.limit ?? MCP_TOOL_LIMITS.searchDefault,
    includeDeprecated: args.include_deprecated ?? false,
  });
  if (!described.ok) {
    return described;
  }
  const hits = described.value;
  const notFound = hits.length === 0;
  return ok({
    kind: "json",
    value: {
      query: args.query,
      results: hits.map((hit) => searchHitToMcpJson(hit)),
      not_found: notFound,
      ...(notFound ? { message: context.messages.search.notFoundMessage } : {}),
    },
  });
});

export const getTool: McpToolDefinition = defineTool("get", getSchema, (context, args) => {
  const found = getRule(context.paths, args.id);
  if (!found.ok) {
    return found;
  }
  return ok({ kind: "json", value: ruleToMcpJson(found.value.rule) });
});

export const listRulesTool: McpToolDefinition = defineTool("list_rules", listRulesSchema, (context, args) => {
  const status = args.status ?? "active";
  const limit = args.limit ?? MCP_TOOL_LIMITS.listRulesDefault;
  const described = listRules(context.paths, { status, limit });
  if (!described.ok) {
    return described;
  }
  return ok({
    kind: "json",
    value: {
      total: described.value.total,
      rules: described.value.rules.map((rule) => ruleSummaryToMcpJson(rule)),
    },
  });
});

export const checkTool: McpToolDefinition = defineTool("check", checkSchema, (context) => {
  const report = runCheck(context.paths);
  return ok({ kind: "json", value: checkReportToMcpJson(context.locale, report) });
});
