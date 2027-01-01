import assert from "node:assert/strict";
import test from "node:test";

import { createCliWorkspace } from "./cli-helpers.ts";
import {
  assertCliDeprecateAndMcpApprove,
  assertCliUpdateAndMcpReject,
  assertCreateReviewAndApprove,
  assertFinalQueriesAndLedger,
} from "./e2e-cli-mcp-steps.ts";
import type { Locale } from "./e2e-cli-mcp-types.ts";
import { withMcp } from "./f7-helpers.ts";

async function runCombinedLifecycle(locale: Locale): Promise<string> {
  const fixture = createCliWorkspace(locale);
  try {
    return await withMcp({ cwd: fixture.root }, async (session) => {
      await assertCreateReviewAndApprove(session, fixture.root, locale);
      await assertCliUpdateAndMcpReject(session, fixture.root, locale);
      await assertCliDeprecateAndMcpApprove(session, fixture.root, locale);
      return assertFinalQueriesAndLedger(session, fixture.root, locale);
    });
  } finally {
    fixture.cleanup();
  }
}

test("consolidated CLI and MCP lifecycle shares one canon and ledger in both locales", async () => {
  const spanishRule = await runCombinedLifecycle("es");
  const englishRule = await runCombinedLifecycle("en-US");
  assert.equal(englishRule, spanishRule);
  assert.match(spanishRule, /status: deprecated\nversion: 2\n/u);
  assert.match(spanishRule, /\n\nEl descuento manual máximo es del 15 %\.\n$/u);
});
