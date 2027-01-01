import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { parseJson, runNorma } from "./cli-helpers.ts";

export interface RepoChild {
  readonly name: string;
  readonly dir: string;
  readonly src: string;
}

export type ThreeRepos = readonly [RepoChild, RepoChild, RepoChild];

export interface GetJson {
  readonly meta: { readonly id: string; readonly status: string; readonly version: number };
  readonly body: string;
  readonly path: string;
}

export interface RuleJson {
  readonly id: string;
  readonly status: string;
  readonly version: number;
  readonly body: string;
}

export interface RuleListJson {
  readonly total: number;
  readonly rules: readonly { readonly id: string }[];
}

export interface SearchJson {
  readonly results: readonly { readonly id: string }[];
  readonly not_found: boolean;
}

export interface ProposalJson {
  readonly proposal_id: string;
  readonly status: string;
}

export interface ListedProposals {
  readonly count: number;
  readonly proposals: readonly ProposalJson[];
}

export function runCliJson<T>(root: string, args: readonly string[]): T {
  const result = runNorma(args, { cwd: root });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  return parseJson<T>(result.stdout);
}

export function createThreeRepos(root: string): ThreeRepos {
  const create = (name: string): RepoChild => {
    const dir = join(root, name);
    const src = join(dir, "src");
    mkdirSync(src, { recursive: true });
    return { name, dir, src };
  };
  return [create("api"), create("web"), create("workers")];
}
