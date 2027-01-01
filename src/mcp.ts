import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { defaultDeps } from "#core/deps.ts";
import type { McpProfileName } from "#core/mcp-contract.ts";
import { APP_NAME, APP_VERSION, ENV_VARS, EXIT_CODES } from "#core/types.ts";
import { getMessages, resolveLocale } from "#i18n/index.ts";
import { registerMcpTools } from "#mcp/registry.ts";
import type { McpRuntime } from "#mcp/types.ts";
import { activeLocale, locateWorkspace } from "#mcp/workspace.ts";

export interface McpServerInput {
  readonly root?: string | undefined;
  readonly lang?: string | undefined;
  readonly profile: McpProfileName;
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
}

function createRuntime(input: McpServerInput): McpRuntime {
  return {
    root: input.root,
    lang: input.lang,
    env: input.env,
    cwd: input.cwd,
    profile: input.profile,
    deps: defaultDeps,
  };
}

function createServer(runtime: McpRuntime): Server {
  const initialState = locateWorkspace(runtime);
  const initialLocale = activeLocale(initialState, runtime);
  const server = new Server(
    { name: APP_NAME, version: APP_VERSION },
    {
      capabilities: { tools: { listChanged: true } },
      instructions: getMessages(initialLocale).mcp.instructions,
    },
  );
  registerMcpTools(server, runtime);
  return server;
}

function reportCloseError(error: unknown, runtime: McpRuntime): void {
  if (runtime.env[ENV_VARS.debug] !== "1") {
    return;
  }
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
}

function reportInitialLocaleWarning(runtime: McpRuntime): void {
  const state = locateWorkspace(runtime);
  const locale = activeLocale(state, runtime);
  const resolution = resolveLocale({
    flag: runtime.lang,
    env: runtime.env[ENV_VARS.lang],
    config: state.config?.locale,
  });
  if (!resolution.ok || resolution.value.warning === undefined) {
    return;
  }
  const message = getMessages(locale).cli.warnings.invalidEnvLocale(resolution.value.warning.value, locale);
  process.stderr.write(`${message}\n`);
}

export async function runMcpServer(input: McpServerInput): Promise<number> {
  const runtime = createRuntime(input);
  reportInitialLocaleWarning(runtime);
  const server = createServer(runtime);
  const transport = new StdioServerTransport();
  let resolveClosed: (() => void) | undefined;
  const closed = new Promise<void>((resolve) => {
    resolveClosed = resolve;
  });
  const onStdinEnd = (): void => {
    void server.close().then(
      () => {
        resolveClosed?.();
      },
      (error: unknown) => {
        reportCloseError(error, runtime);
        resolveClosed?.();
      },
    );
  };
  process.stdin.once("end", onStdinEnd);
  await server.connect(transport);
  if (process.stdin.readableEnded) {
    onStdinEnd();
  }
  await closed;
  return EXIT_CODES.success;
}
