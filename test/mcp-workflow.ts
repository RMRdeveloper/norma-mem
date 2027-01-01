import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { makeTempDir } from "./helpers.ts";
import { connectMcp } from "./mcp-helpers.ts";
import {
  approveFirstProposal,
  createFirstProposal,
  inspectApprovedRule,
  inspectBeforeApproval,
  inspectRejectedAndFinish,
  recordJson,
  rejectSecondRule,
  updateRule,
} from "./mcp-workflow-steps.ts";
import type { Recorder, WorkflowOutput, WorkflowState } from "./mcp-workflow-types.ts";

export async function runMcpWorkflow(locale: "es" | "en-US"): Promise<WorkflowOutput> {
  const root = makeTempDir(`norma-mcp-flow-${locale}-`);
  const session = await connectMcp({ cwd: root });
  const recorder: Recorder = { outputs: {}, shapes: {} };
  const state: WorkflowState = { session, root, recorder };
  try {
    const changed = session.waitForToolListChange();
    const init = await recordJson<{ readonly locale: string; readonly message: string }>(
      state,
      "init",
      "norma_init_project",
      { locale },
    );
    await changed;
    assert.equal(init.locale, locale);
    const reviewToken = await createFirstProposal(state);
    const empty = await inspectBeforeApproval(state);
    await approveFirstProposal(state, reviewToken);
    const found = await inspectApprovedRule(state);
    await updateRule(state);
    await rejectSecondRule(state);
    await inspectRejectedAndFinish(state);
    const ruleMarkdown = readFileSync(join(root, "norma", "rules", "REG-DESC-001.md"), "utf8");
    assert.equal(session.stderr(), "");
    return {
      outputs: recorder.outputs,
      shapes: recorder.shapes,
      contextFound: found.contextFound,
      contextEmpty: empty.contextEmpty,
      ruleMarkdown,
    };
  } finally {
    await session.close();
    rmSync(root, { recursive: true, force: true });
  }
}
