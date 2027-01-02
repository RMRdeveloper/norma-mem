import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { overlayEntrySchema } from "./manifest-parts.ts";
import type { OverlayEntry } from "./types.ts";

export const DSH_CONFIG_FILE = "dsh-config.json";

const HEX64 = /^[0-9a-f]{64}$/u;
const hex64Schema = z.string().regex(HEX64, "expected 64 lowercase hex characters");

const dshConfigFileSchema = z.strictObject({
  sha256: hex64Schema,
  bytes: z.number().int().min(0),
});

const dshConfigDirectorySchema = z.strictObject({
  files: z.number().int().min(0),
});

const dshConfigArchiveEntrySchema = z.union([dshConfigFileSchema, dshConfigDirectorySchema]);
const dshConfigChainSchema = z.union([z.array(z.string().min(1)).min(1), z.string().min(1)]);
const dshConfigModelSchema = z.looseObject({
  proveedor: z.string().min(1),
  id_exacto: z.string().min(1),
});

export const dshConfigSchema = z.looseObject({
  schema_version: z.literal(1),
  snapshot_id: z.string().min(1),
  overlays: z.array(overlayEntrySchema).min(1),
  cadenas_de_overlays: z.record(z.string().min(1), dshConfigChainSchema),
  modelos: z.record(z.string().min(1), dshConfigModelSchema),
  archivos: z.record(z.string().min(1), dshConfigArchiveEntrySchema),
});

export type DshConfigArchiveEntry = { readonly sha256: string; readonly bytes: number } | { readonly files: number };

export interface DshConfigModel {
  readonly proveedor: string;
  readonly id_exacto: string;
}

export interface DshConfig {
  readonly schema_version: 1;
  readonly snapshot_id: string;
  readonly overlays: readonly OverlayEntry[];
  readonly cadenas_de_overlays: Readonly<Record<string, readonly string[] | string>>;
  readonly modelos: Readonly<Record<string, DshConfigModel>>;
  readonly archivos: Readonly<Record<string, DshConfigArchiveEntry>>;
}

export type DshConfigReadResult =
  | { readonly status: "ok"; readonly config: DshConfig; readonly errors: readonly string[] }
  | { readonly status: "missing"; readonly config: null; readonly errors: readonly string[] }
  | { readonly status: "invalid"; readonly config: null; readonly errors: readonly string[] };

function copyOverlayEntry(source: z.infer<typeof overlayEntrySchema>): OverlayEntry {
  return {
    role: source.role,
    overlay_id: source.overlay_id,
    path: source.path,
    sha256: source.sha256,
    ...(source.args === undefined ? {} : { args: source.args }),
    ...(source.profile === undefined ? {} : { profile: source.profile }),
    ...(source.locale === undefined ? {} : { locale: source.locale }),
  };
}

function copyArchiveEntry(source: z.infer<typeof dshConfigArchiveEntrySchema>): DshConfigArchiveEntry {
  if ("files" in source) {
    return { files: source.files };
  }
  return { sha256: source.sha256, bytes: source.bytes };
}

function copyChain(source: z.infer<typeof dshConfigChainSchema>): readonly string[] | string {
  return typeof source === "string" ? source : [...source];
}

function toDomainConfig(source: z.infer<typeof dshConfigSchema>): DshConfig {
  return {
    schema_version: source.schema_version,
    snapshot_id: source.snapshot_id,
    overlays: source.overlays.map((overlay) => copyOverlayEntry(overlay)),
    cadenas_de_overlays: Object.fromEntries(
      Object.entries(source.cadenas_de_overlays).map(([modelId, chain]) => [modelId, copyChain(chain)]),
    ),
    modelos: Object.fromEntries(
      Object.entries(source.modelos).map(([modelId, model]) => [
        modelId,
        { proveedor: model.proveedor, id_exacto: model.id_exacto },
      ]),
    ),
    archivos: Object.fromEntries(
      Object.entries(source.archivos).map(([fileName, entry]) => [fileName, copyArchiveEntry(entry)]),
    ),
  };
}

function parseDshConfig(raw: unknown): DshConfigReadResult {
  const parsed = dshConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "invalid",
      config: null,
      errors: parsed.error.issues.map(
        (issue) =>
          `snapshot ${DSH_CONFIG_FILE} is invalid at ${issue.path.map(String).join(".") || "<root>"}: ${issue.message}`,
      ),
    };
  }
  return { status: "ok", config: toDomainConfig(parsed.data), errors: [] };
}

export function readDshConfig(snapshotDir: string): DshConfigReadResult {
  const configPath = join(snapshotDir, DSH_CONFIG_FILE);
  if (!existsSync(configPath)) {
    return { status: "missing", config: null, errors: [`snapshot ${DSH_CONFIG_FILE} is missing`] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, "utf8")) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: "invalid", config: null, errors: [`snapshot ${DSH_CONFIG_FILE} is not valid JSON: ${message}`] };
  }
  return parseDshConfig(raw);
}
