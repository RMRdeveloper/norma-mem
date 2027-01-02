import { DSH_CONFIG_FILE, readDshConfig, type DshConfig } from "./dsh-config-schema.ts";
import {
  compareOverlayWithConfig,
  sameOverlayEntry,
  selectModelOverlayChain,
  verifyModelOverlayFiles,
  type ModelOverlayChain,
  type OverlayEntryView,
} from "./dsh-config.ts";
import { buildTaskSources } from "./dsh-prep-tasks.ts";
import type { MasterManifest, RunManifest } from "./manifest-schema.ts";
import type { ModelEntry } from "./types.ts";

interface SplitOverlays {
  readonly mcpOverlays: readonly OverlayEntryView[];
  readonly additionalOverlays: readonly OverlayEntryView[];
}

function splitOverlays(overlays: readonly OverlayEntryView[]): SplitOverlays {
  const firstAdditional = overlays.findIndex((overlay) => overlay.role !== "mcp");
  if (firstAdditional === -1) {
    return { mcpOverlays: overlays, additionalOverlays: [] };
  }
  return {
    mcpOverlays: overlays.slice(0, firstAdditional),
    additionalOverlays: overlays.slice(firstAdditional),
  };
}

function expectedTaskMcpOverlays(manifest: RunManifest): readonly OverlayEntryView[] {
  if (manifest.block === "search" || manifest.block === "integrity") {
    return [];
  }
  const split = manifest.dataset_split === "dev" ? "dev" : "all";
  const overlays: OverlayEntryView[] = [];
  for (const task of buildTaskSources(manifest.block, { split })) {
    if (!overlays.some((entry) => entry.overlay_id === task.overlay.overlay_id)) {
      overlays.push(task.overlay);
    }
  }
  return overlays;
}

function verifyMcpOverlayTraceability(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly mcpOverlays: readonly OverlayEntryView[];
}): readonly string[] {
  const errors: string[] = [];
  for (const overlay of input.mcpOverlays) {
    const masterOverlay = input.master.overlays.find((candidate) => candidate.overlay_id === overlay.overlay_id);
    if (masterOverlay === undefined) {
      errors.push(`overlay ${overlay.overlay_id} is not registered in snapshot master-manifest.json`);
    } else if (JSON.stringify(overlay) !== JSON.stringify(masterOverlay)) {
      errors.push(`overlay ${overlay.overlay_id} does not match snapshot master-manifest.json`);
    }
  }
  const expected = expectedTaskMcpOverlays(input.manifest);
  if (
    JSON.stringify(input.mcpOverlays.map((overlay) => overlay.overlay_id)) !==
    JSON.stringify(expected.map((overlay) => overlay.overlay_id))
  ) {
    errors.push(
      `MCP overlays do not match the task matrix for ${input.manifest.block}/${input.manifest.dataset_split}`,
    );
  }
  return errors;
}

function additionalChainShapeErrors(additionalOverlays: readonly OverlayEntryView[]): readonly string[] {
  const errors: string[] = [];
  if (
    additionalOverlays.length !== 2 ||
    additionalOverlays[0]?.role !== "config" ||
    additionalOverlays[1]?.role !== "model"
  ) {
    errors.push(
      "overlays after MCP must be exactly one config overlay followed by one model overlay (MCP -> config -> model)",
    );
  }
  for (const overlay of additionalOverlays) {
    if (overlay.role === "mcp") {
      errors.push(`MCP overlay ${overlay.overlay_id} must precede config/model overlays`);
    }
  }
  return errors;
}

function singleChainPositionErrors(input: {
  readonly actual: OverlayEntryView;
  readonly expected: OverlayEntryView;
  readonly modelId: string;
}): readonly string[] {
  if (input.actual.role !== input.expected.role) {
    return [
      `overlay ${input.actual.overlay_id} has role ${input.actual.role}; expected ${input.expected.role} for model ${input.modelId}`,
    ];
  }
  if (input.actual.overlay_id !== input.expected.overlay_id) {
    return [
      `manifest ${input.expected.role} overlay must be ${input.expected.overlay_id} for model ${input.modelId} (found ${input.actual.overlay_id})`,
    ];
  }
  return [`overlay ${input.actual.overlay_id} does not match snapshot ${DSH_CONFIG_FILE}`];
}

function chainPositionErrors(input: {
  readonly additionalOverlays: readonly OverlayEntryView[];
  readonly chain: ModelOverlayChain;
  readonly modelId: string;
}): readonly string[] {
  const errors: string[] = [];
  const expectedChain: readonly OverlayEntryView[] = [input.chain.config, input.chain.model];
  for (const [index, expected] of expectedChain.entries()) {
    const actual = input.additionalOverlays[index];
    if (actual === undefined) {
      errors.push(`manifest overlays are missing ${expected.role} overlay ${expected.overlay_id}`);
      continue;
    }
    if (!sameOverlayEntry(actual, expected)) {
      errors.push(...singleChainPositionErrors({ actual, expected, modelId: input.modelId }));
    }
  }
  for (const extra of input.additionalOverlays.slice(expectedChain.length)) {
    errors.push(`unexpected extra overlay ${extra.overlay_id} after the config/model chain`);
  }
  return errors;
}

const MODEL_ENTRY_FIELDS = [
  "provider",
  "runtime",
  "id",
  "version",
  "quantization",
  "temperature",
  "seed",
  "host",
  "client",
] as const satisfies readonly (keyof ModelEntry)[];

function modelFieldMismatches(candidate: ModelEntry, declaredModel: ModelEntry): readonly string[] {
  return MODEL_ENTRY_FIELDS.filter((field) => !Object.is(candidate[field], declaredModel[field]));
}

function manifestModelConsistencyErrors(manifest: RunManifest, declaredModel: ModelEntry): readonly string[] {
  const errors: string[] = [];
  if (manifest.models.length !== 1) {
    errors.push(`manifest.models must declare exactly one model; found ${String(manifest.models.length)}`);
  }
  if (!manifest.models.some((model) => model.id === declaredModel.id)) {
    errors.push(`manifest.models does not include declared model ${declaredModel.id}`);
  }
  const otherModelIds = manifest.models.filter((model) => model.id !== declaredModel.id).map((model) => model.id);
  if (otherModelIds.length > 0) {
    errors.push(`manifest.models must declare only the selected model ${declaredModel.id}`);
  }
  for (const model of manifest.models) {
    const mismatchedFields = modelFieldMismatches(model, declaredModel);
    if (mismatchedFields.length > 0) {
      errors.push(
        `manifest.models entry ${model.id} must match manifest.model exactly (mismatched fields: ${mismatchedFields.join(", ")})`,
      );
    }
  }
  return errors;
}

function additionalOverlayRegistrationErrors(input: {
  readonly config: DshConfig;
  readonly additionalOverlays: readonly OverlayEntryView[];
}): readonly string[] {
  const errors: string[] = [];
  for (const overlay of input.additionalOverlays) {
    errors.push(...compareOverlayWithConfig({ config: input.config, overlay }));
  }
  return errors;
}

function verifySelectedChain(input: {
  readonly snapshotDir: string;
  readonly chain: ModelOverlayChain;
  readonly additionalOverlays: readonly OverlayEntryView[];
  readonly modelId: string;
}): readonly string[] {
  return [
    ...verifyModelOverlayFiles({ snapshotDir: input.snapshotDir, chain: input.chain }),
    ...chainPositionErrors({
      additionalOverlays: input.additionalOverlays,
      chain: input.chain,
      modelId: input.modelId,
    }),
  ];
}

function additionalOverlayChainErrors(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly snapshotDir: string;
  readonly additionalOverlays: readonly OverlayEntryView[];
  readonly config: DshConfig;
}): readonly string[] {
  const errors: string[] = [
    ...additionalChainShapeErrors(input.additionalOverlays),
    ...additionalOverlayRegistrationErrors({ config: input.config, additionalOverlays: input.additionalOverlays }),
  ];
  const declaredModel = input.manifest.model;
  if (declaredModel === undefined) {
    return [...errors, "manifest.model is required to validate config/model overlays"];
  }
  errors.push(...manifestModelConsistencyErrors(input.manifest, declaredModel));
  const selection = selectModelOverlayChain({
    config: input.config,
    snapshotId: input.master.snapshot_id,
    model: declaredModel,
  });
  errors.push(...selection.errors);
  if (selection.chain !== null) {
    errors.push(
      ...verifySelectedChain({
        snapshotDir: input.snapshotDir,
        chain: selection.chain,
        additionalOverlays: input.additionalOverlays,
        modelId: declaredModel.id,
      }),
    );
  }
  return errors;
}

function additionalOverlayTraceabilityErrors(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly snapshotDir: string;
  readonly additionalOverlays: readonly OverlayEntryView[];
}): readonly string[] {
  const configRead = readDshConfig(input.snapshotDir);
  if (input.additionalOverlays.length === 0 && configRead.status === "missing") {
    return [];
  }
  if (configRead.status !== "ok") {
    return [
      ...additionalChainShapeErrors(input.additionalOverlays),
      ...configRead.errors.map((message) => `config/model overlays require snapshot ${DSH_CONFIG_FILE}: ${message}`),
    ];
  }
  return additionalOverlayChainErrors({
    manifest: input.manifest,
    master: input.master,
    snapshotDir: input.snapshotDir,
    additionalOverlays: input.additionalOverlays,
    config: configRead.config,
  });
}

export function verifyOverlayTraceability(input: {
  readonly manifest: RunManifest;
  readonly master: MasterManifest;
  readonly snapshotDir: string;
}): readonly string[] {
  const overlays = input.manifest.overlays;
  if (overlays.length === 0) {
    return ["overlays list must not be empty in a finalized DSH manifest"];
  }
  const errors: string[] = [];
  const primary = overlays.find((overlay) => overlay.overlay_id === input.manifest.overlay_id);
  if (primary === undefined || primary.sha256 !== input.manifest.patch_sha256) {
    errors.push("primary overlay_id/patch_sha256 does not match overlays list");
  } else {
    if (primary.role !== "mcp") {
      errors.push("primary overlay_id must reference an MCP overlay");
    }
    if (overlays[0]?.overlay_id !== input.manifest.overlay_id) {
      errors.push("primary MCP overlay must be first in overlays list");
    }
  }
  const { mcpOverlays, additionalOverlays } = splitOverlays(overlays);
  errors.push(
    ...verifyMcpOverlayTraceability({ manifest: input.manifest, master: input.master, mcpOverlays }),
    ...additionalOverlayTraceabilityErrors({
      manifest: input.manifest,
      master: input.master,
      snapshotDir: input.snapshotDir,
      additionalOverlays,
    }),
  );
  return errors;
}
