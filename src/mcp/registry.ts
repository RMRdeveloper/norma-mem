import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import { workspacePaths } from "#core/config.ts";
import {
  MCP_CHECK_TOOL,
  MCP_INIT_TOOL,
  MCP_TOOL_ANNOTATIONS,
  isMcpToolName,
  isToolInProfile,
  visibleToolsForProfile,
  type McpToolName,
} from "#core/mcp-contract.ts";
import { NormaError } from "#core/result.ts";
import { ENV_VARS, ERROR_CODES, ERROR_PARAM_KEYS } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";
import type { Locale } from "#i18n/types.ts";
import type { McpToolDefinition } from "#mcp/definition.ts";
import { enrichMcpError } from "#mcp/errors.ts";
import { toMcpErrorResult, toMcpSuccessResult } from "#mcp/results.ts";
import { schemaToJsonSchema } from "#mcp/schemas.ts";
import { MCP_TOOL_DEFINITIONS } from "#mcp/tools/index.ts";
import type { McpRuntime, ToolCallContext, WorkspaceState } from "#mcp/types.ts";
import { activeLocale, locateWorkspace } from "#mcp/workspace.ts";

interface ToolCallInput {
  readonly server: Server;
  readonly runtime: McpRuntime;
  readonly definitions: ReadonlyMap<McpToolName, McpToolDefinition>;
  readonly name: string;
  readonly rawArgs: unknown;
}

function buildDefinitionMap(): ReadonlyMap<McpToolName, McpToolDefinition> {
  const definitions = new Map<McpToolName, McpToolDefinition>();
  for (const definition of MCP_TOOL_DEFINITIONS) {
    definitions.set(definition.name, definition);
  }
  return definitions;
}

function sameToolNames(left: readonly McpToolName[], right: readonly McpToolName[]): boolean {
  return left.length === right.length && left.every((name, index) => name === right[index]);
}

function logInternalError(error: unknown, runtime: McpRuntime): void {
  if (runtime.env[ENV_VARS.debug] !== "1") {
    return;
  }
  const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`${detail}\n`);
}

function internalError(error: unknown, runtime: McpRuntime): NormaError {
  logInternalError(error, runtime);
  return new NormaError(ERROR_CODES.internal, {}, { cause: error });
}

function toolUnavailableError(name: string, profile: string): NormaError {
  return new NormaError(ERROR_CODES.toolUnavailable, {
    [ERROR_PARAM_KEYS.tool]: name,
    [ERROR_PARAM_KEYS.profile]: profile,
  });
}

async function notifyToolListChange({
  server,
  runtime,
  beforeState,
  beforeLocale,
}: {
  readonly server: Server;
  readonly runtime: McpRuntime;
  readonly beforeState: WorkspaceState;
  readonly beforeLocale: Locale;
}): Promise<void> {
  const afterState = locateWorkspace(runtime);
  const afterLocale = activeLocale(afterState, runtime);
  const beforeTools = visibleToolsForProfile(runtime.profile, beforeState.paths !== undefined);
  const afterTools = visibleToolsForProfile(runtime.profile, afterState.paths !== undefined);
  if (afterLocale !== beforeLocale || !sameToolNames(beforeTools, afterTools)) {
    await server.sendToolListChanged();
  }
}

function toolPreconditionError(definition: McpToolDefinition, state: WorkspaceState): NormaError | undefined {
  const isInit = definition.name === MCP_INIT_TOOL;
  const isCheck = definition.name === MCP_CHECK_TOOL;
  if (!isInit && state.paths === undefined) {
    return new NormaError(ERROR_CODES.projectNotFound, { [ERROR_PARAM_KEYS.start]: state.startDir });
  }
  if (!isInit && !isCheck && state.configError !== undefined) {
    return state.configError;
  }
  return undefined;
}

function buildToolCallContext(runtime: McpRuntime, state: WorkspaceState, locale: Locale): ToolCallContext {
  return {
    runtime,
    state,
    paths: state.paths ?? workspacePaths(state.startDir),
    locale,
    messages: getMessages(locale),
  };
}

async function invokeTool({ server, runtime, definitions, name, rawArgs }: ToolCallInput): Promise<CallToolResult> {
  const definition = isMcpToolName(name) ? definitions.get(name) : undefined;
  const beforeState = locateWorkspace(runtime);
  const beforeLocale = activeLocale(beforeState, runtime);
  if (definition === undefined || !isToolInProfile(runtime.profile, definition.name)) {
    return toMcpErrorResult(beforeLocale, toolUnavailableError(name, runtime.profile));
  }
  const preconditionError = toolPreconditionError(definition, beforeState);
  if (preconditionError !== undefined) {
    return toMcpErrorResult(beforeLocale, enrichMcpError(preconditionError, definition.name));
  }
  const context = buildToolCallContext(runtime, beforeState, beforeLocale);
  try {
    const outcome = definition.invoke(context, rawArgs);
    if (!outcome.ok) {
      return toMcpErrorResult(beforeLocale, enrichMcpError(outcome.error, definition.name));
    }
    if (definition.name === MCP_INIT_TOOL) {
      await notifyToolListChange({ server, runtime, beforeState, beforeLocale });
    }
    return toMcpSuccessResult(outcome.value);
  } catch (error) {
    return toMcpErrorResult(beforeLocale, internalError(error, runtime));
  }
}

function listTools(runtime: McpRuntime, definitions: ReadonlyMap<McpToolName, McpToolDefinition>) {
  const state = locateWorkspace(runtime);
  const locale = activeLocale(state, runtime);
  const mcpMessages = getMessages(locale).mcp;
  const toolMessages = mcpMessages.tools;
  return visibleToolsForProfile(runtime.profile, state.paths !== undefined).map((name) => {
    const definition = definitions.get(name);
    if (definition === undefined) {
      throw new Error(`Missing MCP tool definition: ${name}`);
    }
    const text = toolMessages[name];
    return {
      name,
      title: text.title,
      description: text.description,
      inputSchema: schemaToJsonSchema(definition.schemaFor(mcpMessages)),
      annotations: { ...MCP_TOOL_ANNOTATIONS[name] },
    };
  });
}

export function registerMcpTools(server: Server, runtime: McpRuntime): void {
  const definitions = buildDefinitionMap();
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: listTools(runtime, definitions),
  }));
  server.setRequestHandler(CallToolRequestSchema, (request) =>
    invokeTool({
      server,
      runtime,
      definitions,
      name: request.params.name,
      rawArgs: request.params.arguments,
    }),
  );
}
