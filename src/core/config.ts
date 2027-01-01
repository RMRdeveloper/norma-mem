import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { z } from "zod";

import { normalizeNewlines } from "#core/frontmatter.ts";
import { WORKSPACE_LAYOUT } from "#core/layout.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import {
  AGENTS_MARKERS,
  CONFIG_SCHEMA_VERSION,
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  ERROR_REASONS,
  SUPPORTED_LOCALES,
  type InitTemplates,
  type InitWorkspaceInput,
  type InitWorkspaceResult,
  type Locale,
  type ResolveWorkspaceInput,
  type WorkspaceConfig,
  type WorkspacePaths,
} from "#core/types.ts";
import { describeScalar, isRecord } from "#core/validation.ts";

export type { InitTemplates, InitWorkspaceInput, InitWorkspaceResult, ResolveWorkspaceInput, WorkspaceConfig };

const TRAILING_NEWLINES = /\n+$/u;
const FALLBACK_LOCALE: Locale = "es";
const CONFIG_FIELDS = {
  schemaVersion: "schema_version",
  locale: "locale",
} as const;

const configSchema = z.looseObject({
  [CONFIG_FIELDS.schemaVersion]: z.literal(CONFIG_SCHEMA_VERSION),
  [CONFIG_FIELDS.locale]: z.enum(SUPPORTED_LOCALES).optional(),
});

interface InitTracker {
  readonly root: string;
  readonly created: string[];
  readonly existing: string[];
}

interface AgentsBlockInput {
  readonly paths: WorkspacePaths;
  readonly templates: InitTemplates;
  readonly tracker: InitTracker;
}

function errnoCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  const code = error.code;
  return typeof code === "string" ? code : undefined;
}

function isExistingFile(filePath: string): boolean {
  try {
    return statSync(filePath).isFile();
  } catch (error) {
    const code = errnoCode(error);
    if (code === "ENOENT" || code === "ENOTDIR") {
      return false;
    }
    throw error;
  }
}

function configError(reason: string, params: Readonly<Record<string, string | number>> = {}, cause?: unknown) {
  const options = cause === undefined ? undefined : { cause };
  return new NormaError(ERROR_CODES.invalidConfig, { [ERROR_PARAM_KEYS.reason]: reason, ...params }, options);
}

function relativePath(root: string, target: string): string {
  return relative(root, target).split(sep).join("/");
}

function ensureFinalNewline(text: string): string {
  const normalized = normalizeNewlines(text);
  return normalized.endsWith("\n") ? normalized : `${normalized}\n`;
}

function hasAgentsBlock(content: string): boolean {
  const startIndex = content.indexOf(AGENTS_MARKERS.start);
  const endIndex = content.indexOf(AGENTS_MARKERS.end);
  return startIndex !== -1 && endIndex > startIndex;
}

function trackDirectory(tracker: InitTracker, directory: string): void {
  const relPath = relativePath(tracker.root, directory);
  if (existsSync(directory)) {
    tracker.existing.push(relPath);
    return;
  }
  mkdirSync(directory, { recursive: true });
  tracker.created.push(relPath);
}

function trackFile(tracker: InitTracker, filePath: string, content: string): boolean {
  const relPath = relativePath(tracker.root, filePath);
  if (existsSync(filePath)) {
    tracker.existing.push(relPath);
    return false;
  }
  mkdirSync(dirname(filePath), { recursive: true });
  try {
    writeFileSync(filePath, content, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (errnoCode(error) === "EEXIST") {
      tracker.existing.push(relPath);
      return false;
    }
    throw error;
  }
  tracker.created.push(relPath);
  return true;
}

function ensureAgentsBlock({ paths, templates, tracker }: AgentsBlockInput): boolean {
  const block = normalizeNewlines(templates.agentsBlock()).replace(TRAILING_NEWLINES, "");
  if (!existsSync(paths.agentsPath)) {
    return trackFile(tracker, paths.agentsPath, `${block}\n`);
  }

  tracker.existing.push(relativePath(tracker.root, paths.agentsPath));
  const normalized = normalizeNewlines(readFileSync(paths.agentsPath, "utf8"));
  if (hasAgentsBlock(normalized)) {
    return false;
  }
  const base = normalized.replace(TRAILING_NEWLINES, "");
  const next = base === "" ? `${block}\n` : `${base}\n\n${block}\n`;
  writeFileSync(paths.agentsPath, next, { encoding: "utf8" });
  return true;
}

function selectStartDirectory({ root, env, cwd }: ResolveWorkspaceInput): string {
  const absoluteCwd = resolve(cwd);
  if (root !== undefined && root.trim() !== "") {
    return resolve(absoluteCwd, root);
  }
  if (env !== undefined && env.trim() !== "") {
    return resolve(absoluteCwd, env);
  }
  return absoluteCwd;
}

export function resolveStartDirectory(input: ResolveWorkspaceInput): string {
  return selectStartDirectory(input);
}

export function workspacePaths(root: string): WorkspacePaths {
  const absoluteRoot = resolve(root);
  const normaDir = join(absoluteRoot, WORKSPACE_LAYOUT.normaDir);
  return {
    root: absoluteRoot,
    normaDir,
    configPath: join(normaDir, WORKSPACE_LAYOUT.configFile),
    readmePath: join(normaDir, WORKSPACE_LAYOUT.readmeFile),
    rulesDir: join(normaDir, WORKSPACE_LAYOUT.rulesDir),
    proposalsDir: join(normaDir, WORKSPACE_LAYOUT.proposalsDir),
    ledgerPath: join(normaDir, WORKSPACE_LAYOUT.ledgerFile),
    agentsPath: join(absoluteRoot, WORKSPACE_LAYOUT.agentsFile),
  };
}

export function findWorkspaceRoot(startDir: string): string | undefined {
  let current = resolve(startDir);
  if (isExistingFile(current)) {
    return undefined;
  }
  while (true) {
    if (isExistingFile(join(current, WORKSPACE_LAYOUT.normaDir, WORKSPACE_LAYOUT.configFile))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return undefined;
    }
    current = parent;
  }
}

export function resolveWorkspace(input: ResolveWorkspaceInput): Result<WorkspacePaths> {
  const startDir = resolveStartDirectory(input);
  const root = findWorkspaceRoot(startDir);
  if (root === undefined) {
    return err(new NormaError(ERROR_CODES.projectNotFound, { [ERROR_PARAM_KEYS.start]: startDir }));
  }
  return ok(workspacePaths(root));
}

export function parseConfig(raw: unknown): Result<WorkspaceConfig> {
  if (!isRecord(raw)) {
    return err(configError(ERROR_REASONS.invalidConfigShape));
  }
  const parsed = configSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path[0];
    if (field === CONFIG_FIELDS.schemaVersion) {
      return err(
        configError(ERROR_REASONS.unsupportedSchemaVersion, {
          [ERROR_PARAM_KEYS.value]: describeScalar(raw[CONFIG_FIELDS.schemaVersion]),
        }),
      );
    }
    if (field === CONFIG_FIELDS.locale) {
      return err(
        configError(ERROR_REASONS.invalidLocale, {
          [ERROR_PARAM_KEYS.value]: describeScalar(raw[CONFIG_FIELDS.locale]),
        }),
      );
    }
    return err(configError(ERROR_REASONS.invalidConfigShape));
  }

  const locale = parsed.data[CONFIG_FIELDS.locale];
  if (locale === undefined) {
    return ok({ schema_version: CONFIG_SCHEMA_VERSION });
  }
  return ok({ schema_version: CONFIG_SCHEMA_VERSION, locale });
}

function readConfigRecord(paths: WorkspacePaths): Result<Record<string, unknown>> {
  if (!isExistingFile(paths.configPath)) {
    return err(configError(ERROR_REASONS.missingConfig));
  }
  const rawText = readFileSync(paths.configPath, "utf8").replace(/^\uFEFF/u, "");
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch (error) {
    return err(configError(ERROR_REASONS.invalidJson, {}, error));
  }
  if (!isRecord(raw)) {
    return err(configError(ERROR_REASONS.invalidConfigShape));
  }
  return ok(raw);
}

export function loadConfig(paths: WorkspacePaths): Result<WorkspaceConfig> {
  const raw = readConfigRecord(paths);
  return raw.ok ? parseConfig(raw.value) : raw;
}

export function updateWorkspaceLocale(paths: WorkspacePaths, locale: Locale): Result<WorkspaceConfig> {
  const raw = readConfigRecord(paths);
  if (!raw.ok) {
    return raw;
  }
  const current = parseConfig(raw.value);
  if (!current.ok) {
    return current;
  }
  const updated: Record<string, unknown> = {
    ...raw.value,
    [CONFIG_FIELDS.schemaVersion]: CONFIG_SCHEMA_VERSION,
    [CONFIG_FIELDS.locale]: locale,
  };
  writeFileSync(paths.configPath, `${JSON.stringify(updated, null, 2)}\n`, "utf8");
  return ok({ schema_version: CONFIG_SCHEMA_VERSION, locale });
}

export function initWorkspace(input: InitWorkspaceInput): InitWorkspaceResult {
  const root = resolve(input.root);
  const paths = workspacePaths(root);
  const tracker: InitTracker = { root, created: [], existing: [] };

  trackDirectory(tracker, paths.normaDir);
  const configText = `${JSON.stringify(
    { [CONFIG_FIELDS.schemaVersion]: CONFIG_SCHEMA_VERSION, [CONFIG_FIELDS.locale]: input.locale },
    null,
    2,
  )}\n`;
  trackFile(tracker, paths.configPath, configText);
  trackFile(tracker, paths.readmePath, ensureFinalNewline(input.templates.normaReadme()));
  trackDirectory(tracker, paths.rulesDir);
  trackDirectory(tracker, paths.proposalsDir);
  trackFile(tracker, paths.ledgerPath, "");

  let agentsUpdated = false;
  if (input.includeAgents ?? true) {
    agentsUpdated = ensureAgentsBlock({ paths, templates: input.templates, tracker });
  }
  const loadedConfig = loadConfig(paths);
  const effectiveLocale = loadedConfig.ok ? (loadedConfig.value.locale ?? FALLBACK_LOCALE) : input.locale;

  return {
    root,
    locale: effectiveLocale,
    created: tracker.created,
    existing: tracker.existing,
    agentsUpdated,
  };
}
