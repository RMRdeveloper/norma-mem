import { McpClient } from "./mcp-client.ts";
import type { SearchExecution } from "./search-types.ts";
import type { Locale } from "./types.ts";

export function openReadOnlySession(
  execution: SearchExecution,
  input: { readonly workspace: string; readonly locale: Locale },
): Promise<McpClient> {
  return McpClient.start({
    binary: execution.binary,
    guard: {
      workspaceRoot: input.workspace,
      cwd: input.workspace,
      expectedRoot: input.workspace,
      hasNorma: true,
    },
    profile: "read-only",
    locale: input.locale,
    verifier: execution.verifier,
  });
}
