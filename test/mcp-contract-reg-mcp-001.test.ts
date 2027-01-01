import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import test from "node:test";

import type { Locale } from "#i18n/types.ts";

import { makeTempDir, makeWorkspace } from "./helpers.ts";
import {
  assertAllAnnotations,
  assertDecisionSchemas,
  assertDescriptionContract,
  assertInstructionsContract,
  assertStrictDescribedSchema,
  NO_APPROVE_ORDER,
  READ_ONLY_ORDER,
  WORKSPACE_ORDER,
} from "./mcp-contract-expectations.ts";
import { callToolJson, connectMcp, listToolDefinitions, listToolNames } from "./mcp-helpers.ts";
import { runReviewTokenGateScenario } from "./mcp-review-token-steps.ts";

async function assertProfileVisibilityAndOrder(): Promise<void> {
  const empty = makeTempDir("norma-contract-empty-");
  const fixture = makeWorkspace({ locale: "es" });
  const fullEmpty = await connectMcp({ cwd: empty });
  const noApprove = await connectMcp({ cwd: fixture.root, args: ["--no-approve"] });
  const readOnly = await connectMcp({ cwd: fixture.root, args: ["--read-only"] });
  const full = await connectMcp({ cwd: fixture.root });
  try {
    assert.deepEqual(await listToolNames(fullEmpty), ["norma_init_project"]);
    await callToolJson(fullEmpty, "norma_init_project", { agents: false, locale: "es" });
    assert.deepEqual(await listToolNames(fullEmpty), [...WORKSPACE_ORDER]);
    assert.deepEqual(await listToolNames(noApprove), [...NO_APPROVE_ORDER]);
    assert.deepEqual(await listToolNames(readOnly), [...READ_ONLY_ORDER]);
    assert.deepEqual(await listToolNames(full), [...WORKSPACE_ORDER]);
  } finally {
    await fullEmpty.close();
    await noApprove.close();
    await readOnly.close();
    await full.close();
    rmSync(empty, { recursive: true, force: true });
    fixture.cleanup();
  }
}

async function assertLocaleContract(locale: Locale): Promise<void> {
  const fixture = makeWorkspace({ locale });
  const session = await connectMcp({ cwd: fixture.root });
  try {
    const tools = await listToolDefinitions(session);
    assert.deepEqual(
      tools.map((tool) => tool.name),
      [...WORKSPACE_ORDER],
    );
    for (const tool of tools) {
      assertStrictDescribedSchema(tool, locale);
      assertDescriptionContract(tool, locale);
    }
    assertDecisionSchemas(tools, locale);
    assertAllAnnotations(tools);
    assertInstructionsContract(session.client.getInstructions() ?? "", locale);
  } finally {
    await session.close();
    fixture.cleanup();
  }
}

async function assertLocaleReviewGate(locale: Locale): Promise<void> {
  const fixture = makeWorkspace({ locale });
  const session = await connectMcp({ cwd: fixture.root });
  try {
    await runReviewTokenGateScenario(locale, fixture, session);
  } finally {
    await session.close();
    fixture.cleanup();
  }
}

test("REG-MCP-001 profiles expose deterministic order and init_project only without a workspace", async () => {
  await assertProfileVisibilityAndOrder();
});

test("REG-MCP-001 schemas, annotations, descriptions and instructions hold in es and en-US", async () => {
  await assertLocaleContract("es");
  await assertLocaleContract("en-US");
});

test("REG-MCP-001 review_token is required and invalidated by proposal or rule changes without writes", async () => {
  await assertLocaleReviewGate("es");
  await assertLocaleReviewGate("en-US");
});
