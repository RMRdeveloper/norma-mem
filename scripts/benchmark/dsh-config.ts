import { existsSync } from "node:fs";
import { basename, isAbsolute, relative, resolve } from "node:path";

import { REPO_ROOT } from "./data.ts";
import { DSH_CONFIG_FILE, readDshConfig, type DshConfig } from "./dsh-config-schema.ts";
import { environmentError } from "./errors.ts";
import { sha256File } from "./files.ts";
import type { ModelEntry, OverlayEntry } from "./types.ts";

export interface OverlayEntryView {
  readonly role: "mcp" | "model" | "config";
  readonly overlay_id: string;
  readonly path: string;
  readonly sha256: string;
  readonly args?: readonly string[] | undefined;
  readonly profile?: "full" | "no-approve" | "read-only" | undefined;
  readonly locale?: "es" | "en-US" | undefined;
}

export interface ModelOverlayChain {
  readonly config: OverlayEntry;
  readonly model: OverlayEntry;
}

export interface ModelOverlaySelection {
  readonly chain: ModelOverlayChain | null;
  readonly errors: readonly string[];
}

export function sameOverlayEntry(left: OverlayEntryView, right: OverlayEntryView): boolean {
  return (
    left.role === right.role &&
    left.overlay_id === right.overlay_id &&
    left.path === right.path &&
    left.sha256 === right.sha256 &&
    JSON.stringify(left.args) === JSON.stringify(right.args) &&
    left.profile === right.profile &&
    left.locale === right.locale
  );
}

function findRegisteredOverlay(input: { readonly config: DshConfig; readonly overlayId: string }): {
  readonly overlay: OverlayEntry | null;
  readonly errors: readonly string[];
} {
  const matches = input.config.overlays.filter((overlay) => overlay.overlay_id === input.overlayId);
  if (matches.length === 0) {
    return {
      overlay: null,
      errors: [`overlay ${input.overlayId} is not registered in snapshot ${DSH_CONFIG_FILE}`],
    };
  }
  if (matches.length > 1) {
    return {
      overlay: null,
      errors: [`overlay ${input.overlayId} is duplicated in snapshot ${DSH_CONFIG_FILE}`],
    };
  }
  const overlay = matches[0];
  if (overlay === undefined) {
    return {
      overlay: null,
      errors: [`overlay ${input.overlayId} is not registered in snapshot ${DSH_CONFIG_FILE}`],
    };
  }
  return { overlay, errors: [] };
}

export function compareOverlayWithConfig(input: {
  readonly config: DshConfig;
  readonly overlay: OverlayEntryView;
}): readonly string[] {
  const registered = findRegisteredOverlay({ config: input.config, overlayId: input.overlay.overlay_id });
  if (registered.overlay === null) {
    return registered.errors;
  }
  if (!sameOverlayEntry(registered.overlay, input.overlay)) {
    return [`overlay ${input.overlay.overlay_id} does not match snapshot ${DSH_CONFIG_FILE}`];
  }
  return [];
}

function archiveConsistencyErrors(input: {
  readonly config: DshConfig;
  readonly overlay: OverlayEntry;
}): readonly string[] {
  const fileName = basename(input.overlay.path);
  const entry = input.config.archivos[fileName];
  if (entry === undefined) {
    return [];
  }
  if ("files" in entry) {
    return [`${DSH_CONFIG_FILE} archivos entry ${fileName} must be a file hash`];
  }
  if (entry.sha256 !== input.overlay.sha256) {
    return [`${DSH_CONFIG_FILE} archivos sha256 for ${fileName} does not match overlay ${input.overlay.overlay_id}`];
  }
  return [];
}

export function verifyOverlayFileHash(input: {
  readonly snapshotDir: string;
  readonly overlay: OverlayEntryView;
}): readonly string[] {
  const snapshotRoot = resolve(input.snapshotDir);
  const candidates = isAbsolute(input.overlay.path)
    ? [resolve(input.overlay.path)]
    : [resolve(REPO_ROOT, input.overlay.path), resolve(snapshotRoot, input.overlay.path)];
  const existing = candidates.find((candidate) => existsSync(candidate));
  if (existing === undefined) {
    return [`overlay ${input.overlay.overlay_id} file is missing: ${input.overlay.path}`];
  }
  const inside = relative(snapshotRoot, existing);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) {
    return [`overlay ${input.overlay.overlay_id} file is outside the snapshot directory: ${input.overlay.path}`];
  }
  if (sha256File(existing) !== input.overlay.sha256) {
    return [`overlay ${input.overlay.overlay_id} sha256 does not match actual file hash`];
  }
  return [];
}

function modelRegistrationErrors(input: {
  readonly config: DshConfig;
  readonly model: Pick<ModelEntry, "id" | "provider">;
}): readonly string[] {
  const registeredModel = input.config.modelos[input.model.id];
  if (registeredModel === undefined) {
    return [`model ${input.model.id} is not registered in snapshot ${DSH_CONFIG_FILE}`];
  }
  const errors: string[] = [];
  if (registeredModel.id_exacto !== input.model.id) {
    errors.push(
      `model ${input.model.id} does not match id_exacto ${registeredModel.id_exacto} in snapshot ${DSH_CONFIG_FILE}`,
    );
  }
  if (registeredModel.proveedor !== input.model.provider) {
    errors.push(`model ${input.model.id} provider ${input.model.provider} does not match snapshot ${DSH_CONFIG_FILE}`);
  }
  return errors;
}

interface ChainOverlayIds {
  readonly configOverlayId: string | null;
  readonly modelOverlayId: string | null;
  readonly errors: readonly string[];
}

function chainOverlayIds(config: DshConfig, modelId: string): ChainOverlayIds {
  const rawChain = config.cadenas_de_overlays[modelId];
  if (!Array.isArray(rawChain)) {
    return {
      configOverlayId: null,
      modelOverlayId: null,
      errors: [`overlay chain for model ${modelId} is not registered in snapshot ${DSH_CONFIG_FILE}`],
    };
  }
  if (rawChain.length !== 3) {
    return {
      configOverlayId: null,
      modelOverlayId: null,
      errors: [`overlay chain for model ${modelId} must contain MCP, config and model entries`],
    };
  }
  const configOverlayId = rawChain[1];
  const modelOverlayId = rawChain[2];
  if (configOverlayId === undefined || modelOverlayId === undefined) {
    return {
      configOverlayId: null,
      modelOverlayId: null,
      errors: [`overlay chain for model ${modelId} is incomplete in snapshot ${DSH_CONFIG_FILE}`],
    };
  }
  return { configOverlayId, modelOverlayId, errors: [] };
}

function chainRoleErrors(input: {
  readonly config: DshConfig;
  readonly modelId: string;
  readonly configOverlay: OverlayEntry | null;
  readonly modelOverlay: OverlayEntry | null;
}): readonly string[] {
  const errors: string[] = [];
  if (input.configOverlay !== null && input.configOverlay.role !== "config") {
    errors.push(
      `overlay ${input.configOverlay.overlay_id} has role ${input.configOverlay.role} in snapshot ${DSH_CONFIG_FILE}; expected config`,
    );
  }
  if (input.modelOverlay !== null && input.modelOverlay.role !== "model") {
    errors.push(
      `overlay ${input.modelOverlay.overlay_id} has role ${input.modelOverlay.role} in snapshot ${DSH_CONFIG_FILE}; expected model`,
    );
  }
  if (input.modelOverlay !== null && input.modelOverlay.overlay_id !== `model-${input.modelId}`) {
    errors.push(`model overlay ${input.modelOverlay.overlay_id} does not correspond to model ${input.modelId}`);
  }
  if (input.configOverlay !== null) {
    errors.push(...archiveConsistencyErrors({ config: input.config, overlay: input.configOverlay }));
  }
  if (input.modelOverlay !== null) {
    errors.push(...archiveConsistencyErrors({ config: input.config, overlay: input.modelOverlay }));
  }
  return errors;
}

function resolveChainOverlays(input: { readonly config: DshConfig; readonly modelId: string }): {
  readonly configOverlay: OverlayEntry | null;
  readonly modelOverlay: OverlayEntry | null;
  readonly errors: readonly string[];
} {
  const ids = chainOverlayIds(input.config, input.modelId);
  if (ids.configOverlayId === null || ids.modelOverlayId === null) {
    return { configOverlay: null, modelOverlay: null, errors: ids.errors };
  }
  const configLookup = findRegisteredOverlay({ config: input.config, overlayId: ids.configOverlayId });
  const modelLookup = findRegisteredOverlay({ config: input.config, overlayId: ids.modelOverlayId });
  return {
    configOverlay: configLookup.overlay,
    modelOverlay: modelLookup.overlay,
    errors: [
      ...configLookup.errors,
      ...modelLookup.errors,
      ...chainRoleErrors({
        config: input.config,
        modelId: input.modelId,
        configOverlay: configLookup.overlay,
        modelOverlay: modelLookup.overlay,
      }),
    ],
  };
}

export function selectModelOverlayChain(input: {
  readonly config: DshConfig;
  readonly snapshotId: string;
  readonly model: Pick<ModelEntry, "id" | "provider">;
}): ModelOverlaySelection {
  const errors: string[] = [];
  if (input.config.snapshot_id !== input.snapshotId) {
    errors.push(
      `${DSH_CONFIG_FILE} snapshot_id ${input.config.snapshot_id} does not match snapshot ${input.snapshotId}`,
    );
  }
  errors.push(...modelRegistrationErrors({ config: input.config, model: input.model }));
  const resolved = resolveChainOverlays({ config: input.config, modelId: input.model.id });
  errors.push(...resolved.errors);
  if (errors.length > 0 || resolved.configOverlay === null || resolved.modelOverlay === null) {
    return { chain: null, errors };
  }
  return { chain: { config: resolved.configOverlay, model: resolved.modelOverlay }, errors: [] };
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
  if (selection.chain === null) {
    throw environmentError(
      "dsh_config_invalid",
      `Snapshot ${DSH_CONFIG_FILE} does not define a valid overlay chain for model ${input.model.id}`,
      { errors: selection.errors },
    );
  }
  const fileErrors = [
    ...verifyOverlayFileHash({ snapshotDir: input.snapshotDir, overlay: selection.chain.config }),
    ...verifyOverlayFileHash({ snapshotDir: input.snapshotDir, overlay: selection.chain.model }),
  ];
  if (fileErrors.length > 0) {
    throw environmentError(
      "dsh_config_invalid",
      `Snapshot ${DSH_CONFIG_FILE} does not define a valid overlay chain for model ${input.model.id}`,
      { errors: fileErrors },
    );
  }
  return [...input.usedOverlays, selection.chain.config, selection.chain.model];
}
