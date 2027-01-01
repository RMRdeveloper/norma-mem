import type { Deps } from "#core/deps.ts";
import type { McpProfileName } from "#core/mcp-contract.ts";
import type { NormaError, Result } from "#core/result.ts";
import type { WorkspaceConfig, WorkspacePaths } from "#core/types.ts";
import type { Locale, Messages } from "#i18n/types.ts";

export interface McpRuntime {
  readonly root: string | undefined;
  readonly lang: string | undefined;
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
  readonly profile: McpProfileName;
  readonly deps: Deps;
}

export interface WorkspaceState {
  readonly startDir: string;
  readonly paths: WorkspacePaths | undefined;
  readonly config: WorkspaceConfig | undefined;
  readonly configError: NormaError | undefined;
}

export interface ToolCallContext {
  readonly runtime: McpRuntime;
  readonly state: WorkspaceState;
  readonly paths: WorkspacePaths;
  readonly locale: Locale;
  readonly messages: Messages;
}

export type ToolPayload =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "json"; readonly value: unknown };

export type ToolHandlerResult = Result<ToolPayload, NormaError>;
