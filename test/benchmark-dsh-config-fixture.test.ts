import { statSync } from "node:fs";
import { join } from "node:path";

import { overlayEntries } from "../scripts/benchmark/dsh-overlays.ts";
import { sha256File, writeJsonFile, writeTextFile } from "../scripts/benchmark/files.ts";
import type { ModelEntry, OverlayEntry } from "../scripts/benchmark/types.ts";

export const OTHER_MODEL_ID = "other-model";

export const TEST_MODEL: ModelEntry = {
  provider: "test",
  runtime: "test-runtime",
  id: "test-model",
  version: "1",
  quantization: "none",
  temperature: 0,
  seed: 1,
  host: "test-host",
  client: "dsh",
};

interface DshConfigFixtureFiles {
  readonly configPath: string;
  readonly modelPath: string;
  readonly otherModelPath: string;
}

function fileEntry(path: string): { readonly sha256: string; readonly bytes: number } {
  return { sha256: sha256File(path), bytes: statSync(path).size };
}

function writeDshConfigFiles(configDir: string): DshConfigFixtureFiles {
  const configPath = join(configDir, "config-opencode-go.cordis.yml");
  const modelPath = join(configDir, `model-${TEST_MODEL.id}.cordis.yml`);
  const otherModelPath = join(configDir, `model-${OTHER_MODEL_ID}.cordis.yml`);
  writeTextFile(configPath, "- id: llm-pi-ai\n  config:\n    providers:\n      test: {}\n");
  writeTextFile(modelPath, `- id: agent-default-model\n  config:\n    provider: ${TEST_MODEL.provider}\n`);
  writeTextFile(otherModelPath, "- id: agent-default-model\n  config:\n    provider: test\n");
  return { configPath, modelPath, otherModelPath };
}

function overlayFixture(input: {
  readonly role: "config" | "model";
  readonly overlayId: string;
  readonly relativePath: string;
  readonly absolutePath: string;
}): OverlayEntry {
  return {
    role: input.role,
    overlay_id: input.overlayId,
    path: input.relativePath,
    sha256: sha256File(input.absolutePath),
  };
}

function dshConfigOverlayFixtures(files: DshConfigFixtureFiles): {
  readonly modelOverlayId: string;
  readonly otherOverlayId: string;
  readonly overlays: readonly OverlayEntry[];
} {
  const modelOverlayId = `model-${TEST_MODEL.id}`;
  const otherOverlayId = `model-${OTHER_MODEL_ID}`;
  const configOverlay = overlayFixture({
    role: "config",
    overlayId: "config-opencode-go",
    relativePath: "dsh-config/config-opencode-go.cordis.yml",
    absolutePath: files.configPath,
  });
  const modelOverlay = overlayFixture({
    role: "model",
    overlayId: modelOverlayId,
    relativePath: `dsh-config/${modelOverlayId}.cordis.yml`,
    absolutePath: files.modelPath,
  });
  const otherModelOverlay = overlayFixture({
    role: "model",
    overlayId: otherOverlayId,
    relativePath: `dsh-config/${otherOverlayId}.cordis.yml`,
    absolutePath: files.otherModelPath,
  });
  return {
    modelOverlayId,
    otherOverlayId,
    overlays: [...overlayEntries(), configOverlay, modelOverlay, otherModelOverlay],
  };
}

function dshConfigPayload(input: {
  readonly snapshotId: string;
  readonly files: DshConfigFixtureFiles;
}): Record<string, unknown> {
  const { modelOverlayId, otherOverlayId, overlays } = dshConfigOverlayFixtures(input.files);
  return {
    schema_version: 1,
    snapshot_id: input.snapshotId,
    created_at: "2027-01-01T00:00:00.000Z",
    created_by: "test-fixture",
    status: "test",
    modelos: {
      [TEST_MODEL.id]: { proveedor: TEST_MODEL.provider, id_exacto: TEST_MODEL.id },
      [OTHER_MODEL_ID]: { proveedor: TEST_MODEL.provider, id_exacto: OTHER_MODEL_ID },
    },
    overlays,
    cadenas_de_overlays: {
      [TEST_MODEL.id]: ["<overlay MCP de la tarea, rol mcp>", "config-opencode-go", modelOverlayId],
      [OTHER_MODEL_ID]: ["<overlay MCP de la tarea, rol mcp>", "config-opencode-go", otherOverlayId],
      orden_cli: "dsh --profile headless --patch <mcp> --patch <config-opencode-go> --patch <model-...>",
    },
    archivos: {
      "config-opencode-go.cordis.yml": fileEntry(input.files.configPath),
      [`${modelOverlayId}.cordis.yml`]: fileEntry(input.files.modelPath),
      [`${otherOverlayId}.cordis.yml`]: fileEntry(input.files.otherModelPath),
    },
    host: { dsh_version: "0.4.0-rc.2", dsh_profile: "headless" },
    configuracion_efectiva: {},
    validacion: { dump_config: { runs: 0, all_pass: false } },
    conflictos_y_brechas: [],
    pendientes_antes_de_bloques: [],
  };
}

export function writeDshConfigFixture(snapshotDir: string, snapshotId: string): void {
  const files = writeDshConfigFiles(join(snapshotDir, "dsh-config"));
  writeJsonFile(join(snapshotDir, "dsh-config.json"), dshConfigPayload({ snapshotId, files }));
}
