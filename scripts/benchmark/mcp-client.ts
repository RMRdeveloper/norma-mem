import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { performance } from "node:perf_hooks";

import { BinaryVerifier, createControlledEnv, type BinarySpec } from "./binary.ts";
import { environmentError, isBenchmarkError } from "./errors.ts";
import {
  asResponse,
  CLIENT_INFO,
  DEFAULT_REQUEST_TIMEOUT_MS,
  isRecord,
  JSON_RPC_VERSION,
  MCP_PROTOCOL_VERSION,
  parseJsonText,
  parseToolContent,
  profileArgs,
  STREAM_LIMIT,
  type JsonRpcResponse,
  type ToolCallResult,
  type ToolDefinitionSummary,
} from "./mcp-protocol.ts";
import type { Locale, McpProfile } from "./types.ts";
import { assertWorkspaceGuard, type WorkspaceGuardInput } from "./workspace-guard.ts";

export type { ToolCallResult, ToolDefinitionSummary, ToolTextBlock } from "./mcp-protocol.ts";

interface PendingRequest {
  readonly resolve: (response: JsonRpcResponse) => void;
  readonly reject: (error: Error) => void;
  readonly timer: NodeJS.Timeout;
}

export interface McpClientOptions {
  readonly binary: BinarySpec;
  readonly guard: WorkspaceGuardInput;
  readonly profile: McpProfile;
  readonly locale: Locale;
  readonly verifier?: BinaryVerifier;
  readonly requestTimeoutMs?: number;
}

export class McpClient {
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<number, PendingRequest>();
  private readonly defaultTimeoutMs: number;
  private readonly exitPromise: Promise<void>;
  private nextId = 1;
  private buffer = "";
  private stderrText = "";
  private exited = false;
  private protocolError: string | null = null;

  private constructor(child: ChildProcessWithoutNullStreams, defaultTimeoutMs: number) {
    this.child = child;
    this.defaultTimeoutMs = defaultTimeoutMs;
    this.exitPromise = new Promise<void>((resolveExit) => {
      child.on("close", () => {
        this.exited = true;
        this.rejectPending("MCP server exited before responding");
        resolveExit();
      });
    });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => this.consumeStdout(chunk));
    child.stderr.on("data", (chunk: string) => {
      if (this.stderrText.length < STREAM_LIMIT) {
        this.stderrText += chunk.slice(0, STREAM_LIMIT - this.stderrText.length);
      }
    });
    child.on("error", (error) => this.rejectPending(`MCP server process error: ${error.message}`));
    child.stdin.on("error", (error) => this.rejectPending(`MCP stdin error: ${error.message}`));
  }

  static async start(options: McpClientOptions): Promise<McpClient> {
    const guard = assertWorkspaceGuard(options.guard);
    const verifier = options.verifier ?? new BinaryVerifier();
    verifier.ensure(options.binary);
    const args = [...options.binary.prefixArgs, ...profileArgs(options.profile, options.locale)];
    const child = spawn(options.binary.execPath, args, {
      cwd: guard.cwd,
      env: createControlledEnv(options.binary),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const client = new McpClient(child, options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS);
    try {
      await client.initialize();
      return client;
    } catch (error) {
      await client.close();
      if (isBenchmarkError(error)) {
        throw error;
      }
      throw environmentError("mcp_start_failed", "MCP initialization failed", null, error);
    }
  }

  private rejectPending(message: string): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(environmentError("mcp_protocol_error", message));
    }
    this.pending.clear();
  }

  private failProtocol(message: string): void {
    if (this.protocolError === null) {
      this.protocolError = message;
    }
    this.rejectPending(message);
  }

  private consumeStdout(chunk: string): void {
    this.buffer += chunk;
    for (;;) {
      const newline = this.buffer.indexOf("\n");
      if (newline < 0) {
        return;
      }
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (line !== "") {
        this.handleLine(line);
      }
    }
  }

  private handleLine(line: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch (error) {
      this.failProtocol(`MCP stdout emitted invalid JSON: ${error instanceof Error ? error.message : "parse error"}`);
      return;
    }
    const response = asResponse(parsed);
    if (response === null) {
      this.failProtocol("MCP stdout emitted a non-object JSON-RPC frame");
      return;
    }
    if (typeof response.id === "number") {
      const pending = this.pending.get(response.id);
      if (pending !== undefined) {
        clearTimeout(pending.timer);
        this.pending.delete(response.id);
        pending.resolve(response);
      }
    }
  }

  private sendRequest(method: string, params: unknown, timeoutMs?: number): Promise<JsonRpcResponse> {
    if (this.exited) {
      throw environmentError("mcp_protocol_error", "MCP server is not running");
    }
    if (this.protocolError !== null) {
      throw environmentError("mcp_protocol_error", this.protocolError);
    }
    const id = this.nextId;
    this.nextId += 1;
    const effectiveTimeout = timeoutMs ?? this.defaultTimeoutMs;
    return new Promise<JsonRpcResponse>((resolveRequest, rejectRequest) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rejectRequest(environmentError("mcp_timeout", `MCP request timed out after ${effectiveTimeout} ms: ${method}`));
      }, effectiveTimeout);
      this.pending.set(id, { resolve: resolveRequest, reject: rejectRequest, timer });
      const payload = { jsonrpc: JSON_RPC_VERSION, id, method, params };
      this.child.stdin.write(`${JSON.stringify(payload)}\n`, (error) => {
        if (error !== null && error !== undefined) {
          const pending = this.pending.get(id);
          if (pending !== undefined) {
            clearTimeout(pending.timer);
            this.pending.delete(id);
            pending.reject(environmentError("mcp_stdin_failed", `MCP stdin write failed: ${error.message}`));
          }
        }
      });
    });
  }

  private async initialize(): Promise<void> {
    const response = await this.sendRequest("initialize", {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: CLIENT_INFO,
    });
    if (response.error !== undefined) {
      throw environmentError("mcp_initialize_failed", `MCP initialize failed: ${response.error.message}`);
    }
    if (!isRecord(response.result)) {
      throw environmentError("mcp_invalid_result", "MCP initialize returned an invalid result");
    }
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: JSON_RPC_VERSION, method: "notifications/initialized" })}\n`);
  }

  async listTools(timeoutMs?: number): Promise<readonly ToolDefinitionSummary[]> {
    const response = await this.sendRequest("tools/list", {}, timeoutMs);
    if (response.error !== undefined) {
      throw environmentError("mcp_protocol_error", `MCP tools/list error: ${response.error.message}`);
    }
    if (!isRecord(response.result) || !Array.isArray(response.result["tools"])) {
      throw environmentError("mcp_invalid_result", "MCP tools/list did not return a tools array");
    }
    const tools: ToolDefinitionSummary[] = [];
    for (const tool of response.result["tools"]) {
      if (!isRecord(tool) || typeof tool["name"] !== "string") {
        throw environmentError("mcp_invalid_result", "MCP tools/list returned an invalid tool entry");
      }
      tools.push({ name: tool["name"] });
    }
    return tools;
  }

  async callTool(name: string, args: Readonly<Record<string, unknown>>, timeoutMs?: number): Promise<ToolCallResult> {
    const started = performance.now();
    const response = await this.sendRequest("tools/call", { name, arguments: args }, timeoutMs);
    const durationMs = performance.now() - started;
    if (response.error !== undefined) {
      throw environmentError("mcp_protocol_error", `MCP protocol error calling ${name}: ${response.error.message}`);
    }
    return this.parseToolCall(name, response.result, durationMs);
  }

  private parseToolCall(name: string, result: unknown, durationMs: number): ToolCallResult {
    const content = parseToolContent(result, name);
    const textBlock = content.find((block) => block.type === "text" && typeof block.text === "string");
    const text = textBlock?.text ?? "";
    const isError = isRecord(result) && result["isError"] === true;
    if (isError) {
      return { isError: true, text, json: null, jsonError: null, content, durationMs };
    }
    const parsed = parseJsonText(text, name);
    return { isError: false, text, json: parsed.value, jsonError: parsed.error, content, durationMs };
  }

  async callToolJson(
    name: string,
    args: Readonly<Record<string, unknown>>,
    timeoutMs?: number,
  ): Promise<ToolCallResult> {
    const callResult = await this.callTool(name, args, timeoutMs);
    if (!callResult.isError && callResult.jsonError !== null) {
      throw environmentError("mcp_invalid_json", `MCP ${name} returned invalid JSON: ${callResult.jsonError}`);
    }
    return callResult;
  }

  getStderr(): string {
    return this.stderrText;
  }

  async close(): Promise<void> {
    if (this.exited) {
      return;
    }
    this.child.stdin.end();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<void>((resolveTimeout) => {
      timer = setTimeout(resolveTimeout, 3000);
      timer.unref();
    });
    await Promise.race([this.exitPromise, timeout]);
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    if (!this.exited) {
      this.child.kill("SIGKILL");
      await this.exitPromise;
    }
  }
}
