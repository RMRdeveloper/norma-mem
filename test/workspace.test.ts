import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

import { findWorkspaceRoot, initWorkspace, resolveWorkspace, workspacePaths } from "#core/config.ts";
import { ERROR_CODES } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";

import { makeTempDir, requireErr, requireOk } from "./helpers.ts";

function initialize(root: string): void {
  initWorkspace({ root, locale: "es", templates: getMessages("es").templates });
}

function makeFixture(t: TestContext): string {
  const root = makeTempDir();
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  return root;
}

test("resolveWorkspace finds a single project root from the root and any subdirectory", (t) => {
  const root = makeFixture(t);
  const project = join(root, "app");
  initialize(project);
  const nested = join(project, "src", "features", "billing");
  mkdirSync(nested, { recursive: true });

  assert.equal(requireOk(resolveWorkspace({ cwd: project })).root, project);
  assert.equal(requireOk(resolveWorkspace({ cwd: nested })).root, project);
  assert.equal(findWorkspaceRoot(nested), project);
});

test("resolveWorkspace shares one parent workspace across independent child repos", (t) => {
  const root = makeFixture(t);
  const workspace = join(root, "acme");
  initialize(workspace);
  const apiSource = join(workspace, "api", "src");
  const webSource = join(workspace, "web", "src");
  mkdirSync(apiSource, { recursive: true });
  mkdirSync(webSource, { recursive: true });

  assert.equal(requireOk(resolveWorkspace({ cwd: apiSource })).root, workspace);
  assert.equal(requireOk(resolveWorkspace({ cwd: webSource })).root, workspace);
  assert.equal(requireOk(resolveWorkspace({ cwd: join(workspace, "api") })).root, workspace);
});

test("the nearest nested workspace wins over its parent", (t) => {
  const root = makeFixture(t);
  const outer = join(root, "outer");
  const inner = join(outer, "inner");
  initialize(outer);
  initialize(inner);
  const innerSource = join(inner, "src");
  const outerSource = join(outer, "src");
  mkdirSync(innerSource, { recursive: true });
  mkdirSync(outerSource, { recursive: true });

  assert.equal(requireOk(resolveWorkspace({ cwd: innerSource })).root, inner);
  assert.equal(requireOk(resolveWorkspace({ cwd: inner })).root, inner);
  assert.equal(requireOk(resolveWorkspace({ cwd: outerSource })).root, outer);
  assert.equal(requireOk(resolveWorkspace({ cwd: outer })).root, outer);
});

test("--root and NORMA_ROOT resolve the workspace from outside, with flag precedence", (t) => {
  const root = makeFixture(t);
  const first = join(root, "first");
  const second = join(root, "second");
  initialize(first);
  initialize(second);
  const firstChild = join(first, "packages", "api");
  mkdirSync(firstChild, { recursive: true });
  const unrelated = join(root, "unrelated");
  mkdirSync(unrelated, { recursive: true });

  assert.equal(requireOk(resolveWorkspace({ root: firstChild, cwd: unrelated })).root, first);
  assert.equal(requireOk(resolveWorkspace({ env: firstChild, cwd: unrelated })).root, first);
  assert.equal(requireOk(resolveWorkspace({ root: first, env: second, cwd: unrelated })).root, first);
  assert.equal(requireOk(resolveWorkspace({ env: second, cwd: unrelated })).root, second);
  assert.equal(requireOk(resolveWorkspace({ root: "packages/api", cwd: first })).root, first);
});

test("an uninitialized directory returns sin_proyecto with the resolved start directory", (t) => {
  const root = makeFixture(t);
  const start = join(root, "empty");
  mkdirSync(start, { recursive: true });
  const error = requireErr(resolveWorkspace({ cwd: start }));
  assert.equal(error.code, ERROR_CODES.projectNotFound);
  assert.equal(error.params["start"], start);
  assert.equal(findWorkspaceRoot(start), undefined);
});

test("resolveWorkspace does not ascend from a file path to discover its parent workspace", (t) => {
  const root = makeFixture(t);
  initialize(root);
  const file = join(root, "AGENTS.md");
  const error = requireErr(resolveWorkspace({ root: file, cwd: root }));
  assert.equal(error.code, ERROR_CODES.projectNotFound);
  assert.equal(error.params["start"], file);
  assert.equal(findWorkspaceRoot(file), undefined);
});

test("workspacePaths builds all fixed paths under the resolved root", (t) => {
  const root = makeFixture(t);
  const paths = workspacePaths(join(root, "relative", "..", "project"));
  assert.equal(paths.root, join(root, "project"));
  assert.equal(paths.normaDir, join(root, "project", "norma"));
  assert.equal(paths.configPath, join(root, "project", "norma", "config.json"));
  assert.equal(paths.rulesDir, join(root, "project", "norma", "rules"));
  assert.equal(paths.proposalsDir, join(root, "project", "norma", "proposals"));
  assert.equal(paths.ledgerPath, join(root, "project", "norma", "ledger.jsonl"));
  assert.equal(paths.agentsPath, join(root, "project", "AGENTS.md"));
});
