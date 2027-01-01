import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { initWorkspace, workspacePaths } from "#core/config.ts";
import type { Deps } from "#core/deps.ts";
import { serializeFrontmatter } from "#core/frontmatter.ts";
import type { NormaError, Result } from "#core/result.ts";
import { parseProposal, parseProposalId, parseRule, proposalToMarkdown, ruleToMarkdown } from "#core/rules.ts";
import { writeProposalAtomic, writeRuleAtomic } from "#core/store.ts";
import type { Locale, RelationType, Rule, RuleStatus, WorkspacePaths } from "#core/types.ts";
import { getMessages } from "#i18n/index.ts";

export const FIXED_TODAY = "2027-01-01";
export const FIXED_NOW_ISO = "2027-01-01T05:00:00.000Z";
export const FIXED_PROPOSAL_ID = "P-0001";

export function requireOk<T>(result: Result<T>): T {
  if (!result.ok) {
    throw new Error(`Expected an ok result, got error: ${result.error.code}`);
  }
  return result.value;
}

export function requireErr(result: Result<unknown>): NormaError {
  if (result.ok) {
    throw new Error("Expected an error result, got ok.");
  }
  return result.error;
}

export const fixedDeps: Deps = {
  today: () => FIXED_TODAY,
  nowIso: () => FIXED_NOW_ISO,
  nextProposalId: () => requireOk(parseProposalId(FIXED_PROPOSAL_ID)),
};

export interface WorkspaceFixture {
  readonly root: string;
  readonly paths: WorkspacePaths;
  readonly cleanup: () => void;
}

export interface MakeWorkspaceOptions {
  readonly locale?: Locale;
  readonly includeAgents?: boolean | undefined;
}

export function makeTempDir(prefix = "norma-mem-test-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function makeWorkspace(options: MakeWorkspaceOptions = {}): WorkspaceFixture {
  const root = makeTempDir();
  const locale = options.locale ?? "es";
  try {
    initWorkspace({
      root,
      locale,
      templates: getMessages(locale).templates,
      includeAgents: options.includeAgents ?? true,
    });
  } catch (error) {
    rmSync(root, { recursive: true, force: true });
    throw error;
  }
  return {
    root,
    paths: workspacePaths(root),
    cleanup: () => {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

export function seedRule(paths: WorkspacePaths, markdown: string): void {
  const rule = requireOk(parseRule(markdown));
  writeRuleAtomic(paths, rule.id, ruleToMarkdown(rule));
}

export function seedProposal(paths: WorkspacePaths, markdown: string): void {
  const proposal = requireOk(parseProposal(markdown));
  writeProposalAtomic(paths, proposal.id, proposalToMarkdown(proposal));
}

export interface RuleFixtureInput {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly status?: RuleStatus;
  readonly version?: number;
  readonly owner?: string;
  readonly tags?: readonly string[];
  readonly scope?: readonly string[];
  readonly relations?: readonly { readonly type: RelationType; readonly target: string }[];
  readonly updatedAt?: string;
  readonly approvedBy?: string;
  readonly source?: string;
}

export function makeRule(input: RuleFixtureInput): Rule {
  const frontmatter: Record<string, unknown> = {
    id: input.id,
    title: input.title,
    status: input.status ?? "active",
    version: input.version ?? 1,
    owner: input.owner ?? "Ventas",
    ...(input.source === undefined ? {} : { source: input.source }),
    tags: input.tags ?? [],
    scope: input.scope ?? [],
    ...(input.relations === undefined ? {} : { relations: input.relations }),
    updated_at: input.updatedAt ?? FIXED_TODAY,
    approved_by: input.approvedBy ?? "Ronald M.",
  };
  return requireOk(parseRule(serializeFrontmatter(frontmatter, input.body)));
}

export function cleanEnv(overrides: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("NORMA_")) {
      delete env[key];
    }
  }
  for (const [key, value] of Object.entries(overrides)) {
    env[key] = value;
  }
  return env;
}

export interface BundleResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

const BUNDLE_PATH = fileURLToPath(new URL("../dist/norma.cjs", import.meta.url));

export function runBundle(args: readonly string[], env: NodeJS.ProcessEnv = cleanEnv()): BundleResult {
  const child = spawnSync(process.execPath, [BUNDLE_PATH, ...args], { encoding: "utf8", env });
  if (child.error !== undefined) {
    throw new Error(`Could not run the bundle: ${child.error.message}`, { cause: child.error });
  }
  return {
    status: child.status,
    stdout: child.stdout ?? "",
    stderr: child.stderr ?? "",
  };
}
