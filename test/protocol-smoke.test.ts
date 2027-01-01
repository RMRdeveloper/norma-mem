import assert from "node:assert/strict";
import test from "node:test";

import { MCP_WORKSPACE_TOOLS } from "#core/mcp-contract.ts";

import { createCliWorkspace, parseJson, runNorma, seedRuleWithCli } from "./cli-helpers.ts";
import { cleanEnv } from "./helpers.ts";

interface ProtocolFrame {
  readonly jsonrpc: string;
  readonly id?: number;
  readonly result?: unknown;
  readonly error?: unknown;
}

interface SearchOutput {
  readonly not_found: boolean;
  readonly results: readonly { readonly id: string }[];
}

const PROTOCOL_REQUESTS: readonly string[] = [
  JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "norma-raw-smoke", version: "0.1.0" },
    },
  }),
  JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
  JSON.stringify({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "norma_search_rules", arguments: { query: "descuento" } },
  }),
];

function parseProtocolFrames(stdout: string): readonly ProtocolFrame[] {
  const rawLines = stdout.split(/\r?\n/u).filter((line) => line !== "");
  assert.ok(rawLines.length > 0, "MCP stdout must contain protocol frames");
  return rawLines.map((line) => {
    const parsed: unknown = JSON.parse(line);
    assert.equal(typeof parsed, "object");
    assert.notEqual(parsed, null);
    if (typeof parsed !== "object" || parsed === null) {
      throw new Error("Frame is not an object");
    }
    const frame = parsed as ProtocolFrame;
    assert.equal(frame.jsonrpc, "2.0");
    return frame;
  });
}

function seedSharedRule(root: string): void {
  seedRuleWithCli(root, {
    id: "REG-PROTO-001",
    title: "Descuento protocolo",
    owner: "Ventas",
    body: "El descuento manual máximo es del 15 %.",
  });
}

test("MCP stdio emits only protocol frames on stdout and keeps diagnostics off stdout", (t) => {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  seedSharedRule(fixture.root);
  const result = runNorma(["mcp"], {
    cwd: fixture.root,
    input: `${PROTOCOL_REQUESTS.join("\n")}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  const frames = parseProtocolFrames(result.stdout);
  assert.deepEqual(
    frames.map((frame) => frame.id),
    [1, 2, 3],
  );
  const initialized = frames[0]?.result as {
    readonly protocolVersion: string;
    readonly serverInfo: { readonly name: string; readonly version: string };
    readonly instructions: string;
  };
  assert.equal(initialized.serverInfo.name, "norma");
  assert.equal(initialized.serverInfo.version, "0.1.1");
  assert.equal(initialized.protocolVersion, "2024-11-05");
  assert.match(initialized.instructions, /memoria de lógica de negocio/u);
  const listed = frames[1]?.result as { readonly tools: readonly { readonly name: string }[] };
  assert.deepEqual(
    listed.tools.map((tool) => tool.name),
    [...MCP_WORKSPACE_TOOLS],
  );
  const called = frames[2]?.result as {
    readonly isError: boolean;
    readonly content: readonly { readonly type: string; readonly text?: string }[];
  };
  assert.equal(called.isError, false);
  const search = parseJson<SearchOutput>(called.content[0]?.text ?? "");
  assert.equal(search.not_found, false);
  assert.equal(search.results[0]?.id, "REG-PROTO-001");
});

test("MCP stdio keeps invalid NORMA_LANG warnings on stderr without contaminating stdout", (t) => {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  seedSharedRule(fixture.root);
  const result = runNorma(["mcp"], {
    cwd: fixture.root,
    env: cleanEnv({ NORMA_LANG: "fr" }),
    input: `${PROTOCOL_REQUESTS.join("\n")}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, 'Aviso: NORMA_LANG="fr" no está soportado; se usa el locale "es".\n');
  assert.equal(result.stdout.includes("Aviso"), false);
  const frames = parseProtocolFrames(result.stdout);
  assert.deepEqual(
    frames.map((frame) => frame.id),
    [1, 2, 3],
  );
  const firstFrame = frames[0];
  assert.ok(firstFrame !== undefined);
  const instructions = (firstFrame.result as { readonly instructions: string }).instructions;
  assert.match(instructions, /memoria de lógica de negocio/u);
});

test("CLI keeps stdout clean for JSON output, warnings and errors", (t) => {
  const fixture = createCliWorkspace("en-US");
  t.after(fixture.cleanup);
  seedSharedRule(fixture.root);
  const version = runNorma(["--version"], { cwd: fixture.root });
  assert.deepEqual(version, { status: 0, stdout: "norma 0.1.1\n", stderr: "" });
  const listed = runNorma(["list", "--json"], {
    cwd: fixture.root,
    env: cleanEnv({ NORMA_LANG: "fr" }),
  });
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(listed.stderr, 'Warning: NORMA_LANG="fr" is not supported; using locale "en-US".\n');
  const listPayload = parseJson<{ readonly total: number; readonly rules: readonly { readonly id: string }[] }>(
    listed.stdout,
  );
  assert.equal(listPayload.total, 1);
  assert.equal(listPayload.rules[0]?.id, "REG-PROTO-001");
  const missing = runNorma(["show", "REG-NOPE-001"], { cwd: fixture.root });
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, "");
  assert.match(missing.stderr, /^Error \[regla_no_encontrada\]: Rule not found: REG-NOPE-001\. .+\n$/u);
  const usage = runNorma(["--bogus"], { cwd: fixture.root });
  assert.equal(usage.status, 2);
  assert.equal(usage.stdout, "");
  assert.match(usage.stderr, /^Error \[uso\]:/u);
  const checked = runNorma(["check", "--json"], { cwd: fixture.root });
  assert.equal(checked.status, 0, checked.stderr);
  assert.equal(checked.stderr, "");
  assert.equal(parseJson<{ readonly ok: boolean }>(checked.stdout).ok, true);
});
