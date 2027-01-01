import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import {
  APPROVER,
  EXPECTED_APP_VERSION,
  EXPECTED_RULE_VERSION,
  EXPECTED_STATS,
  LEDGER_SEQUENCE,
  LOCALE_FIXTURES,
  OWNER,
  PROPOSAL_ID,
  PROPOSAL_KIND,
  PROPOSAL_STATUS,
  REQUIRED_TOOLS,
  RULE_ID,
  TOOL_NAMES,
  expectSuccess,
  parseJson,
  readWorkspaceLocale,
  runBinary,
} from "./support.mjs";

const JSON_RPC_VERSION = "2.0";
const MCP_PROTOCOL_VERSION = "2024-11-05";
const SERVER_NAME = "norma";
const MCP_METHODS = Object.freeze({
  INITIALIZE: "initialize",
  INITIALIZED_NOTIFICATION: "notifications/initialized",
  TOOLS_LIST: "tools/list",
  TOOLS_CALL: "tools/call",
});
const CLIENT_INFO = Object.freeze({ name: "norma-sea-smoke", version: EXPECTED_APP_VERSION });

function toolCall({ id, name, args }) {
  return {
    jsonrpc: JSON_RPC_VERSION,
    id,
    method: MCP_METHODS.TOOLS_CALL,
    params: { name, arguments: args },
  };
}

function sessionRequests(locale) {
  return [
    {
      jsonrpc: JSON_RPC_VERSION,
      id: 1,
      method: MCP_METHODS.INITIALIZE,
      params: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: CLIENT_INFO,
      },
    },
    { jsonrpc: JSON_RPC_VERSION, method: MCP_METHODS.INITIALIZED_NOTIFICATION },
    { jsonrpc: JSON_RPC_VERSION, id: 2, method: MCP_METHODS.TOOLS_LIST, params: {} },
    toolCall({ id: 3, name: TOOL_NAMES.INIT_PROJECT, args: { locale } }),
    { jsonrpc: JSON_RPC_VERSION, id: 4, method: MCP_METHODS.TOOLS_LIST, params: {} },
  ];
}

function proposeAndReviewRequests(locale) {
  const fixture = LOCALE_FIXTURES[locale];
  return [
    toolCall({
      id: 5,
      name: TOOL_NAMES.PROPOSE_CHANGE,
      args: {
        kind: PROPOSAL_KIND.CREATE,
        rule_id: RULE_ID,
        title: fixture.title,
        owner: OWNER,
        body: fixture.body,
        author: APPROVER,
      },
    }),
    toolCall({
      id: 6,
      name: TOOL_NAMES.REVIEW_PROPOSAL,
      args: { proposal_id: PROPOSAL_ID },
    }),
  ];
}

function decisionAndCheckRequests(locale, reviewToken) {
  const fixture = LOCALE_FIXTURES[locale];
  return [
    {
      jsonrpc: JSON_RPC_VERSION,
      id: 1,
      method: MCP_METHODS.INITIALIZE,
      params: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: CLIENT_INFO,
      },
    },
    { jsonrpc: JSON_RPC_VERSION, method: MCP_METHODS.INITIALIZED_NOTIFICATION },
    toolCall({
      id: 7,
      name: TOOL_NAMES.APPROVE_PROPOSAL,
      args: { proposal_id: PROPOSAL_ID, approved_by: APPROVER, review_token: reviewToken, confirm: true },
    }),
    toolCall({ id: 8, name: TOOL_NAMES.SEARCH, args: { query: fixture.query } }),
    toolCall({ id: 9, name: TOOL_NAMES.CONTEXT, args: { task: fixture.query } }),
    toolCall({ id: 10, name: TOOL_NAMES.CHECK, args: {} }),
  ];
}

function buildRequests(requests) {
  return requests.map((request) => JSON.stringify(request));
}

function parseMcpFrames(stdout, locale) {
  const frames = new Map();
  const lines = stdout.split(/\r?\n/u).filter((line) => line !== "");
  assert.ok(lines.length > 0, `MCP produced no frames for ${locale}`);
  for (const line of lines) {
    const frame = parseJson(line, `MCP frame (${locale})`);
    assert.equal(frame.jsonrpc, JSON_RPC_VERSION);
    if (frame.id !== undefined) {
      frames.set(frame.id, frame);
    }
  }
  return frames;
}

function toolTextFrom(frames, requestId, toolName) {
  const frame = frames.get(requestId);
  assert.ok(frame !== undefined, `Missing MCP response ${requestId} for ${toolName}`);
  assert.equal(frame.error, undefined, `MCP protocol error for ${toolName}: ${JSON.stringify(frame.error)}`);
  assert.ok(frame.result !== undefined, `Missing MCP result for ${toolName}`);
  assert.notEqual(frame.result.isError, true, `MCP ${toolName} failed: ${JSON.stringify(frame.result.content)}`);
  const textBlock = frame.result.content?.find((block) => block.type === "text");
  assert.ok(textBlock !== undefined && typeof textBlock.text === "string", `Missing text content for ${toolName}`);
  return textBlock.text;
}

function assertSessionReady({ frames, locale }) {
  const initialized = frames.get(1);
  assert.ok(initialized !== undefined, `Missing MCP initialize response for ${locale}`);
  assert.equal(initialized.result.serverInfo.name, SERVER_NAME);
  assert.equal(initialized.result.serverInfo.version, EXPECTED_APP_VERSION);
  assert.equal(initialized.result.protocolVersion, MCP_PROTOCOL_VERSION);
  assert.equal(typeof initialized.result.instructions, "string");
  assert.ok(initialized.result.instructions.length > 0);
  const beforeInit = frames.get(2);
  assert.ok(beforeInit !== undefined, `Missing pre-init tools/list response for ${locale}`);
  assert.deepEqual(
    beforeInit.result.tools.map((tool) => tool.name),
    [TOOL_NAMES.INIT_PROJECT],
  );
}

function assertProjectInitialized({ frames, workDir, locale }) {
  const initializedProject = parseJson(
    toolTextFrom(frames, 3, TOOL_NAMES.INIT_PROJECT),
    `MCP ${TOOL_NAMES.INIT_PROJECT} (${locale})`,
  );
  assert.equal(initializedProject.ok, true);
  assert.equal(readWorkspaceLocale(workDir), locale);
  const afterInit = frames.get(4);
  assert.ok(afterInit !== undefined, `Missing post-init tools/list response for ${locale}`);
  assert.deepEqual(
    afterInit.result.tools.map((tool) => tool.name),
    [...REQUIRED_TOOLS],
  );
}

function assertProposalCreated({ frames, locale }) {
  const created = parseJson(
    toolTextFrom(frames, 5, TOOL_NAMES.PROPOSE_CHANGE),
    `MCP ${TOOL_NAMES.PROPOSE_CHANGE} (${locale})`,
  );
  assert.deepEqual(
    { proposal_id: created.proposal_id, status: created.status, kind: created.kind },
    { proposal_id: PROPOSAL_ID, status: PROPOSAL_STATUS.PENDING, kind: PROPOSAL_KIND.CREATE },
  );
}

function assertProposalReviewed({ frames, locale }) {
  const reviewed = parseJson(
    toolTextFrom(frames, 6, TOOL_NAMES.REVIEW_PROPOSAL),
    `MCP ${TOOL_NAMES.REVIEW_PROPOSAL} (${locale})`,
  );
  assert.equal(reviewed.proposal.id, PROPOSAL_ID);
  assert.equal(reviewed.proposal.status, PROPOSAL_STATUS.PENDING);
  assert.ok(Array.isArray(reviewed.next_steps) && reviewed.next_steps.length > 0);
  assert.match(reviewed.review_token, /^[0-9a-f]{64}$/u);
  return reviewed.review_token;
}

function assertProposalApproved({ frames, locale }) {
  const approved = parseJson(
    toolTextFrom(frames, 7, TOOL_NAMES.APPROVE_PROPOSAL),
    `MCP ${TOOL_NAMES.APPROVE_PROPOSAL} (${locale})`,
  );
  assert.deepEqual(
    {
      proposal_id: approved.proposal_id,
      status: approved.status,
      rule_version: approved.rule_version,
      ledger_seq: approved.ledger_seq,
    },
    {
      proposal_id: PROPOSAL_ID,
      status: PROPOSAL_STATUS.APPROVED,
      rule_version: EXPECTED_RULE_VERSION,
      ledger_seq: LEDGER_SEQUENCE,
    },
  );
}

function assertSearchFound({ frames, locale }) {
  const search = parseJson(toolTextFrom(frames, 8, TOOL_NAMES.SEARCH), `MCP ${TOOL_NAMES.SEARCH} (${locale})`);
  assert.equal(search.not_found, false);
  assert.equal(search.results[0]?.id, RULE_ID);
}

function assertContextIncludesRule({ frames, locale }) {
  const fixture = LOCALE_FIXTURES[locale];
  const context = toolTextFrom(frames, 9, TOOL_NAMES.CONTEXT);
  assert.ok(context.includes(RULE_ID), `Context output missing rule id for ${locale}`);
  assert.ok(context.includes(fixture.body), `Context output missing rule body for ${locale}`);
}

function assertMcpCheckClean({ frames, locale }) {
  const checked = parseJson(toolTextFrom(frames, 10, TOOL_NAMES.CHECK), `MCP ${TOOL_NAMES.CHECK} (${locale})`);
  assert.equal(checked.ok, true);
  assert.deepEqual(checked.errors, []);
  assert.deepEqual(checked.warnings, []);
  assert.deepEqual(checked.stats, EXPECTED_STATS);
}

export function smokeMcpLocale({ binaryPath, workRoot, env, locale }) {
  const workDir = join(workRoot, `mcp-${locale}`);
  mkdirSync(workDir);
  const firstPhase = expectSuccess(
    runBinary({
      binaryPath,
      args: ["mcp"],
      cwd: workDir,
      env,
      input: `${buildRequests([...sessionRequests(locale), ...proposeAndReviewRequests(locale)]).join("\n")}\n`,
    }),
    `MCP session (${locale})`,
  );
  const firstFrames = parseMcpFrames(firstPhase, locale);
  assertSessionReady({ frames: firstFrames, locale });
  assertProjectInitialized({ frames: firstFrames, workDir, locale });
  assertProposalCreated({ frames: firstFrames, locale });
  const reviewToken = assertProposalReviewed({ frames: firstFrames, locale });
  const secondPhase = expectSuccess(
    runBinary({
      binaryPath,
      args: ["mcp"],
      cwd: workDir,
      env,
      input: `${buildRequests(decisionAndCheckRequests(locale, reviewToken)).join("\n")}\n`,
    }),
    `MCP decision session (${locale})`,
  );
  const frames = parseMcpFrames(secondPhase, locale);
  assertProposalApproved({ frames, locale });
  assertSearchFound({ frames, locale });
  assertContextIncludesRule({ frames, locale });
  assertMcpCheckClean({ frames, locale });
}
