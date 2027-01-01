import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { cleanEnv, makeTempDir, type BundleResult } from "./helpers.ts";

const BUNDLE_PATH = fileURLToPath(new URL("../dist/norma.cjs", import.meta.url));

export interface CliRunOptions {
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly input?: string;
}

export interface CliWorkspaceFixture {
  readonly root: string;
  readonly cleanup: () => void;
}

export function runNorma(args: readonly string[], options: CliRunOptions = {}): BundleResult {
  const child = spawnSync(process.execPath, [BUNDLE_PATH, ...args], {
    encoding: "utf8",
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    env: options.env ?? cleanEnv(),
    ...(options.input === undefined ? {} : { input: options.input }),
  });
  if (child.error !== undefined) {
    throw new Error(`Could not run the bundle: ${child.error.message}`, { cause: child.error });
  }
  return { status: child.status, stdout: child.stdout ?? "", stderr: child.stderr ?? "" };
}

export function makeCliWorkspace(): CliWorkspaceFixture {
  const root = makeTempDir("norma-cli-test-");
  return {
    root,
    cleanup: () => {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

export function createCliWorkspace(locale: "es" | "en-US"): CliWorkspaceFixture {
  const fixture = makeCliWorkspace();
  const result = runNorma(["init", "--lang", locale], { cwd: fixture.root });
  if (result.status !== 0) {
    fixture.cleanup();
    throw new Error(`init failed: ${result.stderr}`);
  }
  return fixture;
}

export function parseJson<T>(text: string): T {
  return JSON.parse(text) as T;
}

export function readText(path: string): string {
  return readFileSync(path, "utf8");
}

export function writeText(path: string, content: string): void {
  writeFileSync(path, content, "utf8");
}

export function fileExists(path: string): boolean {
  return existsSync(path);
}

export function workspacePath(root: string, ...segments: readonly string[]): string {
  return join(root, ...segments);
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

export function seedRuleWithCli(
  root: string,
  input: {
    readonly id: string;
    readonly title: string;
    readonly owner: string;
    readonly body: string;
    readonly tags?: string;
    readonly scope?: string;
    readonly relations?: readonly string[];
    readonly rationale?: string;
  },
): string {
  const args = [
    "propose",
    "--kind",
    "create",
    "--id",
    input.id,
    "--title",
    input.title,
    "--owner",
    input.owner,
    "--body",
    input.body,
    ...(input.tags === undefined ? [] : ["--tags", input.tags]),
    ...(input.scope === undefined ? [] : ["--scope", input.scope]),
    ...(input.rationale === undefined ? [] : ["--rationale", input.rationale]),
    ...(input.relations ?? []).flatMap((relation) => ["--relation", relation]),
  ];
  const proposed = runNorma(args, { cwd: root });
  if (proposed.status !== 0) {
    throw new Error(`propose failed: ${proposed.stderr}`);
  }
  const match = /P-\d+/u.exec(proposed.stdout);
  if (match === null) {
    throw new Error(`Proposal id missing in output: ${proposed.stdout}`);
  }
  const proposalId = match[0];
  const approved = runNorma(["approve", proposalId, "--by", "Ana Pérez"], { cwd: root });
  if (approved.status !== 0) {
    throw new Error(`approve failed: ${approved.stderr}`);
  }
  return proposalId;
}
