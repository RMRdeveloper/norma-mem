import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import { NormaError } from "#core/result.ts";
import { formatError, type Locale } from "#i18n/index.ts";
import type { ToolPayload } from "#mcp/types.ts";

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
