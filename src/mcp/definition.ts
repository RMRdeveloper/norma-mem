import type { z } from "zod";

import type { McpToolName } from "#core/mcp-contract.ts";
import { err } from "#core/result.ts";
import type { McpMessages } from "#i18n/mcp-types.ts";
import { mapSchemaError } from "#mcp/errors.ts";
import type { ToolCallContext, ToolHandlerResult } from "#mcp/types.ts";

export interface McpToolDefinition {
  readonly name: McpToolName;
  readonly schemaFor: (messages: McpMessages) => z.ZodType;
  readonly invoke: (context: ToolCallContext, rawArgs: unknown) => ToolHandlerResult;
}

export function defineTool<Schema extends z.ZodType>(
  name: McpToolName,
  schema: Schema,
  handler: (context: ToolCallContext, args: z.infer<Schema>) => ToolHandlerResult,
): McpToolDefinition;
export function defineTool<Schema extends z.ZodType>(
  name: McpToolName,
  schema: Schema,
  handler: (context: ToolCallContext, args: z.infer<Schema>) => ToolHandlerResult,
): McpToolDefinition;
export function defineTool<Schema extends z.ZodType>(
  name: McpToolName,
  schema: (messages: McpMessages) => Schema,
  handler: (context: ToolCallContext, args: z.infer<Schema>) => ToolHandlerResult,
): McpToolDefinition;
export function defineTool<Schema extends z.ZodType>(
  name: McpToolName,
  schema: Schema | ((messages: McpMessages) => Schema),
  handler: (context: ToolCallContext, args: z.infer<Schema>) => ToolHandlerResult,
): McpToolDefinition {
  const schemaFor = (messages: McpMessages): Schema => (typeof schema === "function" ? schema(messages) : schema);
  return {
    name,
    schemaFor,
    invoke(context, rawArgs) {
      const parsed = schemaFor(context.messages.mcp).safeParse(rawArgs ?? {});
      if (!parsed.success) {
        return err(mapSchemaError(parsed.error, rawArgs));
      }
      return handler(context, parsed.data);
    },
  };
}
