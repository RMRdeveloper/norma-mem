import { cpSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

import { REPO_ROOT } from "./data.ts";
import { DSH_CONFIG_FILE, readDshConfig } from "./dsh-config-schema.ts";
import { selectModelOverlayChain, verifyModelOverlayFiles } from "./dsh-config.ts";
import { findOverlaySpec, overlayEntries, type OverlaySpec } from "./dsh-overlays.ts";
import { dataError, environmentError } from "./errors.ts";
import { modelEntrySchema } from "./manifest-parts.ts";
import type { DshBlock, ModelEntry, OverlayEntry } from "./types.ts";

export function parseModelsFile(path: string): ModelEntry {
  const absolute = resolve(path);
  if (!existsSync(absolute)) {
    throw dataError(`Models file not found: ${path}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(absolute, "utf8")) as unknown;
  } catch (error) {
    throw dataError(`Models file is not valid JSON: ${path}`, {
      cause: error instanceof Error ? error.message : String(error),
    });
  }
  let candidates: unknown[];
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (typeof raw === "object" && raw !== null) {
    const record = raw as Record<string, unknown>;
    if (Array.isArray(record["models"])) {
      candidates = record["models"];
    } else if (record["model"] === undefined) {
      candidates = [raw];
    } else {
      candidates = [record["model"]];
    }
  } else {
    throw dataError("Models file must contain a model object or models array");
  }
  if (candidates.length !== 1) {
    throw dataError("prepare-dsh requires exactly one model entry per run");
  }
  const parsed = modelEntrySchema.safeParse(candidates[0]);
  if (!parsed.success) {
    throw dataError("Models file failed model entry validation", {
      issues: parsed.error.issues.map((issue) => issue.message),
    });
  }
  return parsed.data;
}

export function renderValue(value: unknown, refs: Readonly<Record<string, string>>): unknown {
  if (typeof value === "string") {
    return value.replaceAll(/\{\{ref:([^}]+)\}\}/gu, (_match, name: string) => {
      const resolvedId = refs[name];
      if (resolvedId === undefined) {
        throw environmentError("fixture_ref_unresolved", `Logical ref ${name} was not resolved by fixture`);
      }
      return resolvedId;
    });
  }
  if (Array.isArray(value)) {
    return value.map((item) => renderValue(item, refs));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, renderValue(item, refs)]),
    );
  }
  return value;
}

export function overlaySpecFor(
  block: DshBlock,
  input: { readonly profile?: string; readonly locale: string; readonly overlay?: string },
): OverlaySpec {
  let fileName: string;
  if (block === "agents") {
    const profileName = input.profile === "read-only" ? "readonly" : "no-approve";
    fileName = `agent-${profileName}-${input.locale}.cordis.yml`;
  } else if (block === "mcp-tools") {
    const raw = input.profile ?? "full";
    const profileName = raw === "read-only" ? "readonly" : raw;
    fileName = `mcp-${profileName}-${input.locale}.cordis.yml`;
  } else if (input.overlay === undefined) {
    fileName = `mcp-full-${input.locale}.cordis.yml`;
  } else {
    fileName = input.overlay.split("/").at(-1) ?? "";
  }
  const spec = findOverlaySpec(fileName);
  if (spec === undefined) {
    throw dataError(`Unknown overlay ${fileName}`);
  }
  return spec;
}

export function entryForSpec(spec: OverlaySpec): OverlayEntry {
  const match = overlayEntries().find((entry) => entry.overlay_id === spec.overlayId);
  if (match === undefined) {
    throw dataError(`Overlay entry missing for ${spec.fileName}`);
  }
  return match;
}

export function copyProjectInto(project: string, workspace: string): void {
  const sourceRoot = join(REPO_ROOT, "benchmarks/v0.1/agents/fixtures/projects", project);
  for (const entry of readdirSync(sourceRoot)) {
    cpSync(join(sourceRoot, entry), join(workspace, entry), { recursive: true, force: false, errorOnExist: false });
  }
}

export function resolvePreparedOverlayChain(input: {
  readonly snapshotDir: string;
  readonly snapshotId: string;
  readonly model: ModelEntry;
  readonly usedOverlays: readonly OverlayEntry[];
}): readonly OverlayEntry[] {
  const readResult = readDshConfig(input.snapshotDir);
  if (readResult.config === null) {
    throw environmentError("dsh_config_invalid", `Snapshot ${DSH_CONFIG_FILE} is missing or invalid`, {
      errors: readResult.errors,
    });
  }
  const selection = selectModelOverlayChain({
    config: readResult.config,
    snapshotId: input.snapshotId,
    model: input.model,
  });
  const chain = selection.chain;
  const errors =
    chain === null
      ? selection.errors
      : [...selection.errors, ...verifyModelOverlayFiles({ snapshotDir: input.snapshotDir, chain })];
  if (chain === null || errors.length > 0) {
    throw environmentError(
      "dsh_config_invalid",
      `Snapshot ${DSH_CONFIG_FILE} does not define a valid overlay chain for model ${input.model.id}`,
      { errors },
    );
  }
  return [...input.usedOverlays, chain.config, chain.model];
}
