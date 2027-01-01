import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

import { cleanEnv } from "./helpers.ts";

const BUNDLE_PATH = fileURLToPath(new URL("../dist/norma.cjs", import.meta.url));
const DEFAULT_TIMEOUT_MS = 3000;

export interface ClientToolResult {
  readonly content: readonly { readonly type: string; readonly text?: string | undefined }[];
  readonly isError?: boolean | undefined;
}

export interface McpConnectOptions {
  readonly cwd: string;
  readonly args?: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
}

export interface McpSession {
  readonly client: Client;
  readonly transport: StdioClientTransport;
  readonly stderr: () => string;
  readonly toolListChanges: () => number;
  readonly waitForToolListChange: (timeoutMs?: number) => Promise<void>;
  readonly close: () => Promise<void>;
}

function toProcessEnv(overrides: Readonly<Record<string, string>> = {}): Record<string, string> {
  const env = cleanEnv(overrides);
  return Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

interface ChangeTracker {
  readonly count: () => number;
  readonly notify: () => void;
  readonly wait: (timeoutMs?: number) => Promise<void>;
}

function createChangeTracker(): ChangeTracker {
  let changes = 0;
  const waiters: (() => void)[] = [];
  return {
    count: () => changes,
    notify: () => {
      changes += 1;
      for (const waiter of waiters.splice(0)) {
        waiter();
      }
    },
    wait: (timeoutMs = DEFAULT_TIMEOUT_MS) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error("Timed out waiting for notifications/tools/list_changed"));
        }, timeoutMs);
        waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      }),
  };
}

function createClient(tracker: ChangeTracker): Client {
  return new Client(
    { name: "norma-test-client", version: "0.1.0" },
    {
      capabilities: {},
      listChanged: {
        tools: {
          onChanged: (error) => {
            if (error === null) {
              tracker.notify();
            }
          },
        },
      },
    },
  );
}

export async function connectMcp(options: McpConnectOptions): Promise<McpSession> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [BUNDLE_PATH, "mcp", ...(options.args ?? [])],
    cwd: options.cwd,
    env: toProcessEnv(options.env),
    stderr: "pipe",
  });
  let stderrText = "";
  transport.stderr?.on("data", (chunk: Buffer | string) => {
    stderrText += chunk.toString();
  });
  const tracker = createChangeTracker();
  const client = createClient(tracker);
  await client.connect(transport);
  return {
    client,
    transport,
    stderr: () => stderrText,
    toolListChanges: tracker.count,
    waitForToolListChange: tracker.wait,
    close: async () => {
      await client.close();
    },
  };
}

export function toolText(result: ClientToolResult): string {
  return result.content
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n");
}

function normalizeToolResult(raw: unknown, name: string): ClientToolResult {
  if (typeof raw !== "object" || raw === null) {
    throw new TypeError(`MCP tool ${name} returned an invalid result`);
  }
  const content = "content" in raw ? raw.content : undefined;
  if (!Array.isArray(content)) {
    throw new TypeError(`MCP tool ${name} did not return content`);
  }
  const blocks: { readonly type: string; readonly text?: string | undefined }[] = [];
  for (const block of content) {
    if (typeof block !== "object" || block === null || !("type" in block) || typeof block.type !== "string") {
      continue;
    }
    const text = "text" in block && typeof block.text === "string" ? block.text : undefined;
    blocks.push(text === undefined ? { type: block.type } : { type: block.type, text });
  }
  const isError = "isError" in raw && typeof raw.isError === "boolean" ? raw.isError : undefined;
  return { content: blocks, ...(isError === undefined ? {} : { isError }) };
}

export async function callTool(
  session: McpSession,
  name: string,
  args: Readonly<Record<string, unknown>> = {},
): Promise<ClientToolResult> {
  const result = await session.client.callTool({ name, arguments: args });
  return normalizeToolResult(result, name);
}

export async function callToolText(
  session: McpSession,
  name: string,
  args: Readonly<Record<string, unknown>> = {},
): Promise<string> {
  const result = await callTool(session, name, args);
  assert.notEqual(result.isError, true, toolText(result));
  return toolText(result);
}

export async function callToolJson<T>(
  session: McpSession,
  name: string,
  args: Readonly<Record<string, unknown>> = {},
): Promise<T> {
  return JSON.parse(await callToolText(session, name, args)) as T;
}

export async function callToolError(
  session: McpSession,
  name: string,
  args: Readonly<Record<string, unknown>> = {},
): Promise<string> {
  const result = await callTool(session, name, args);
  assert.equal(result.isError, true, `Expected an MCP error from ${name}, got: ${toolText(result)}`);
  return toolText(result);
}

export async function listToolDefinitions(session: McpSession): Promise<readonly Tool[]> {
  const listed = await session.client.listTools();
  return listed.tools;
}

export async function listToolNames(session: McpSession): Promise<readonly string[]> {
  return (await listToolDefinitions(session)).map((tool) => tool.name);
}

export function jsonShape(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.length === 0 ? [] : [jsonShape(value[0])];
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value)
      .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, nested]) => [key, jsonShape(nested)]);
    return Object.fromEntries(entries);
  }
  if (value === null) {
    return "null";
  }
  return typeof value;
}
