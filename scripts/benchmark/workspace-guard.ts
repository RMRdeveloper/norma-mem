import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { BENCHMARK_DATA_DIR, benchmarkDataRelativePath, REPO_ROOT } from "./data.ts";
import { environmentError } from "./errors.ts";

export interface GuardedWorkspaceInfo {
  readonly workspace_root: string;
  readonly cwd: string;
  readonly expected_root: string | null;
}

export interface WorkspaceGuardInput {
  readonly workspaceRoot: string;
  readonly cwd?: string;
  readonly expectedRoot?: string | null;
  readonly hasNorma: boolean;
  readonly repoRoot?: string;
  readonly tmpRoot?: string;
}

export interface GuardFailureDetails {
  readonly event: "workspace_guard_failure";
  readonly reason: string;
  readonly role: string;
  readonly relative_path: string;
}

let cachedRepoReal: string | null = null;

export function realpathLoose(path: string): string {
  let cursor = resolve(path);
  const tail: string[] = [];
  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    if (parent === cursor) {
      break;
    }
    tail.unshift(basename(cursor));
    cursor = parent;
  }
  const base = existsSync(cursor) ? realpathSync(cursor) : cursor;
  return tail.length === 0 ? base : join(base, ...tail);
}

export function resolveRepoRoot(): string {
  if (cachedRepoReal !== null) {
    return cachedRepoReal;
  }
  const probed = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const root =
    probed.status === 0 && typeof probed.stdout === "string" && probed.stdout.trim() !== ""
      ? realpathLoose(probed.stdout.trim())
      : realpathLoose(REPO_ROOT);
  cachedRepoReal = root;
  return root;
}

export function clearRepoRootCache(): void {
  cachedRepoReal = null;
}

export function defaultTmpEvalRoot(): string {
  return join(tmpdir(), "norma-eval");
}

export function toPosix(path: string): string {
  return path.replaceAll("\\", "/");
}

export function isInsideOrEqual(child: string, parent: string): boolean {
  const rel = relative(parent, child);
  if (rel === "") {
    return true;
  }
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

export function isStrictlyInside(child: string, parent: string): boolean {
  return child !== parent && isInsideOrEqual(child, parent);
}

function guardFailure(reason: string, role: string, relativePath: string): never {
  const details: GuardFailureDetails = {
    event: "workspace_guard_failure",
    reason,
    role,
    relative_path: relativePath,
  };
  throw environmentError("workspace_guard_failure", `Workspace guard rejected ${role} (${reason})`, details);
}

function findWorkspaceRootFrom(start: string): string | null {
  let cursor = start;
  for (;;) {
    if (existsSync(join(cursor, "norma", "config.json"))) {
      return cursor;
    }
    const parent = dirname(cursor);
    if (parent === cursor) {
      return null;
    }
    cursor = parent;
  }
}

function assertRepositoryIsolation(workspaceReal: string, repoReal: string, tmpRootReal: string): void {
  const runsReal = realpathLoose(join(repoReal, "benchmarks", "runs"));
  const dataReal = realpathLoose(join(repoReal, BENCHMARK_DATA_DIR));
  if (isInsideOrEqual(workspaceReal, runsReal)) {
    guardFailure("inside_benchmarks_runs", "workspace", "benchmarks/runs");
  }
  if (isInsideOrEqual(workspaceReal, dataReal)) {
    guardFailure("inside_benchmarks_data", "workspace", benchmarkDataRelativePath());
  }
  if (isInsideOrEqual(workspaceReal, repoReal)) {
    guardFailure("inside_repo", "workspace", toPosix(relative(repoReal, workspaceReal)) || ".");
  }
  if (!isStrictlyInside(workspaceReal, tmpRootReal)) {
    guardFailure("outside_tmp_eval", "workspace", basename(workspaceReal));
  }
}

function resolveCwd(cwdInput: string, workspaceReal: string): string {
  if (!existsSync(cwdInput)) {
    guardFailure("cwd_missing", "cwd", basename(cwdInput));
  }
  const cwdReal = realpathSync(cwdInput);
  if (!isInsideOrEqual(cwdReal, workspaceReal)) {
    guardFailure("cwd_outside_workspace", "cwd", basename(cwdReal));
  }
  return cwdReal;
}

function assertNoAncestorWorkspace(cwdReal: string): void {
  const ancestor = findWorkspaceRootFrom(cwdReal);
  if (ancestor !== null) {
    guardFailure("unexpected_ancestor_workspace", "ancestor", basename(ancestor));
  }
}

function assertExpectedRoot(cwdReal: string, workspaceReal: string, expectedRoot: string | null | undefined): string {
  if (expectedRoot === undefined || expectedRoot === null) {
    guardFailure("expected_root_missing", "expected_root", ".");
  }
  if (!existsSync(expectedRoot)) {
    guardFailure("expected_root_missing", "expected_root", basename(expectedRoot));
  }
  const expectedReal = realpathSync(expectedRoot);
  if (!isInsideOrEqual(expectedReal, workspaceReal)) {
    guardFailure("expected_root_outside_workspace", "expected_root", basename(expectedReal));
  }
  if (!isInsideOrEqual(cwdReal, expectedReal)) {
    guardFailure("cwd_outside_expected_root", "cwd", basename(cwdReal));
  }
  const resolved = findWorkspaceRootFrom(cwdReal);
  if (resolved === null) {
    guardFailure("workspace_not_found", "expected_root", basename(expectedReal));
  }
  if (resolved !== expectedReal) {
    guardFailure("unexpected_root", "expected_root", basename(expectedReal));
  }
  return expectedReal;
}

export function assertWorkspaceGuard(input: WorkspaceGuardInput): GuardedWorkspaceInfo {
  if (!existsSync(input.workspaceRoot)) {
    guardFailure("workspace_missing", "workspace", basename(input.workspaceRoot));
  }
  const repoReal = realpathLoose(input.repoRoot ?? resolveRepoRoot());
  const tmpRootReal = realpathLoose(input.tmpRoot ?? defaultTmpEvalRoot());
  const workspaceReal = realpathSync(input.workspaceRoot);
  assertRepositoryIsolation(workspaceReal, repoReal, tmpRootReal);
  const cwdReal = resolveCwd(input.cwd ?? input.workspaceRoot, workspaceReal);
  if (!input.hasNorma) {
    assertNoAncestorWorkspace(cwdReal);
    return { workspace_root: workspaceReal, cwd: cwdReal, expected_root: null };
  }
  const expectedReal = assertExpectedRoot(cwdReal, workspaceReal, input.expectedRoot);
  return { workspace_root: workspaceReal, cwd: cwdReal, expected_root: expectedReal };
}

export function assertDevRunsDir(runsDir?: string, repoRoot: string = resolveRepoRoot()): string {
  if (runsDir === undefined || runsDir.trim() === "") {
    throw environmentError("dev_runs_dir_missing", "--dev requires an explicit --runs-dir outside the repository");
  }
  const repoReal = realpathLoose(repoRoot);
  const resolved = realpathLoose(runsDir);
  if (isInsideOrEqual(resolved, repoReal)) {
    throw environmentError("dev_runs_dir_inside_repo", "--dev --runs-dir must resolve outside the repository", {
      event: "dev_guard_failure",
      reason: "runs_dir_inside_repo",
      role: "runs_dir",
      relative_path: toPosix(relative(repoReal, resolved)) || ".",
    });
  }
  if (resolved === realpathLoose(defaultTmpEvalRoot())) {
    throw environmentError(
      "dev_runs_dir_invalid",
      "--dev --runs-dir must be a dedicated directory, not the norma-eval root",
    );
  }
  return resolved;
}

export function assertRunsDirOutsideRepo(runsDir: string | undefined, repoRoot: string = resolveRepoRoot()): string {
  if (runsDir === undefined || runsDir.trim() === "") {
    throw environmentError("pilot_runs_dir_missing", "Pilot --runs-dir must be explicit and outside the repository");
  }
  const repoReal = realpathLoose(repoRoot);
  const resolved = realpathLoose(runsDir);
  if (isInsideOrEqual(resolved, repoReal)) {
    throw environmentError("pilot_runs_dir_inside_repo", "Pilot --runs-dir must resolve outside the repository", {
      event: "dev_guard_failure",
      reason: "runs_dir_inside_repo",
      role: "runs_dir",
      relative_path: toPosix(relative(repoReal, resolved)) || ".",
    });
  }
  return resolved;
}
