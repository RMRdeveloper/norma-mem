import assert from "node:assert/strict";
import test from "node:test";

import { createCliWorkspace } from "./cli-helpers.ts";
import { createThreeRepos } from "./multi-repo-common.ts";
import { runNestedWorkspaceScenario, runUnrelatedWorkspacesScenario } from "./multi-repo-isolation-steps.ts";
import { runMultiRepoSharingScenario } from "./multi-repo-sharing-steps.ts";

test("multi-repo workspace shares one canon, proposals and ledger across three child repos", async (t) => {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  const repos = createThreeRepos(fixture.root);
  await runMultiRepoSharingScenario(fixture.root, repos);
  assert.equal(repos.length, 3);
});

test("nested workspace resolves to the nearest root and isolates both canons", async (t) => {
  const fixture = createCliWorkspace("es");
  t.after(fixture.cleanup);
  await runNestedWorkspaceScenario(fixture.root);
});

test("two unrelated workspaces remain isolated through CLI and MCP", async (t) => {
  const alpha = createCliWorkspace("es");
  const beta = createCliWorkspace("en-US");
  t.after(() => {
    alpha.cleanup();
    beta.cleanup();
  });
  await runUnrelatedWorkspacesScenario(alpha.root, beta.root);
});
