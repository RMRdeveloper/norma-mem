import { environmentError } from "./errors.ts";
import type { Locale, McpProfile } from "./types.ts";

export const JSON_RPC_VERSION = "2.0";
export const MCP_PROTOCOL_VERSION = "2024-11-05";
export const CLIENT_INFO = { name: "norma-benchmark-harness", version: "0.1.1" } as const;
export const DEFAULT_REQUEST_TIMEOUT_MS = 30000;
export const STREAM_LIMIT = 65536;

export interface JsonRpcError {
  readonly code: number;
  readonly message: string;
}

export interface JsonRpcResponse {
  readonly jsonrpc?: string;
  readonly id?: number | string | null;
  readonly result?: unknown;
  readonly error?: JsonRpcError;
  readonly method?: string;
}

export interface ToolTextBlock {
  readonly type: string;
  readonly text?: string;
}

export interface ToolCallResult {
  readonly isError: boolean;
  readonly text: string;
  readonly json: unknown;
  readonly jsonError: string | null;
  readonly content: readonly ToolTextBlock[];
  readonly durationMs: number;
}

export interface ToolDefinitionSummary {
  readonly name: string;
}

export function profileArgs(profile: McpProfile, locale: Locale): readonly string[] {
  if (profile === "no-approve") {
    return ["mcp", "--no-approve", "--lang", locale];
  }
  if (profile === "read-only") {
    return ["mcp", "--read-only", "--lang", locale];
  }
  return ["mcp", "--lang", locale];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asResponse(value: unknown): JsonRpcResponse | null {
  if (!isRecord(value)) {
    return null;
  }
  const error = isRecord(value["error"])
    ? {
        code: typeof value["error"]["code"] === "number" ? value["error"]["code"] : -1,
        message: typeof value["error"]["message"] === "string" ? value["error"]["message"] : "JSON-RPC error",
      }
    : undefined;
  return {
    ...(typeof value["jsonrpc"] === "string" ? { jsonrpc: value["jsonrpc"] } : {}),
    ...(typeof value["id"] === "number" || typeof value["id"] === "string" ? { id: value["id"] } : {}),
    ...(value["result"] === undefined ? {} : { result: value["result"] }),
    ...(error === undefined ? {} : { error }),
    ...(typeof value["method"] === "string" ? { method: value["method"] } : {}),
  };
}

export function parseToolContent(result: unknown, toolName: string): readonly ToolTextBlock[] {
  if (!isRecord(result) || !Array.isArray(result["content"])) {
    throw environmentError("mcp_invalid_result", `MCP ${toolName} returned an invalid content payload`);
  }
  const blocks: ToolTextBlock[] = [];
  for (const item of result["content"]) {
    if (!isRecord(item) || typeof item["type"] !== "string") {
      throw environmentError("mcp_invalid_result", `MCP ${toolName} returned an invalid content block`);
    }
    blocks.push({
      type: item["type"],
      ...(typeof item["text"] === "string" ? { text: item["text"] } : {}),
    });
  }
  return blocks;
}

export function parseJsonText(
  text: string,
  toolName: string,
): { readonly value: unknown; readonly error: string | null } {
  if (text === "") {
    return { value: null, error: `MCP ${toolName} returned empty JSON text` };
  }
  try {
    return { value: JSON.parse(text) as unknown, error: null };
  } catch (error) {
    return { value: null, error: error instanceof Error ? error.message : "invalid JSON" };
  }
}
