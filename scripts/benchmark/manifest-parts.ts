import { z } from "zod";

const HEX64 = /^[0-9a-f]{64}$/u;

const hex64Schema = z.string().regex(HEX64, "expected 64 lowercase hex characters");

export const localeSchema = z.enum(["es", "en-US"]);
export const profileSchema = z.enum(["full", "no-approve", "read-only"]);

export const overlayEntrySchema = z.strictObject({
  role: z.enum(["mcp", "model", "config"]),
  overlay_id: z.string().min(1),
  path: z.string().min(1),
  sha256: hex64Schema,
  args: z.array(z.string()).optional(),
  profile: profileSchema.optional(),
  locale: localeSchema.optional(),
});

export const modelEntrySchema = z.strictObject({
  provider: z.string().min(1),
  runtime: z.string().min(1),
  id: z.string().min(1),
  version: z.string().min(1),
  quantization: z.string().min(1),
  temperature: z.number(),
  seed: z.number().int().nullable(),
  host: z.string().min(1),
  client: z.string().min(1),
});

export const compressedTranscriptSchema = z.strictObject({
  original_path: z.string().min(1),
  archived_path: z.string().min(1),
  original_sha256: hex64Schema,
  original_size_bytes: z.number().int().min(0),
  sha256: hex64Schema,
  size_bytes: z.number().int().min(0),
});

export const sanitizationSchema = z.strictObject({
  applied: z.boolean(),
  rules: z.array(z.string().min(1)),
  replacements_count: z.number().int().min(0),
  files: z.record(z.string().min(1), hex64Schema).optional(),
  compressed: z.array(compressedTranscriptSchema).optional(),
});

export const dshConfigSchema = z.strictObject({
  version: z.string().min(1),
  profile: z.literal("headless"),
  host: z.string().min(1).nullable(),
  models: z.unknown().nullable(),
  open_decisions: z.array(z.string()),
});

export const binaryEntrySchema = z.strictObject({
  platform: z.enum(["linux-x64", "win-x64"]),
  name: z.string().min(1),
  source: z.string().min(1),
  sha256: hex64Schema,
  size_bytes: z.number().int().min(0),
  embedded_node: z.string().min(1).optional(),
  build_command: z.string().min(1).optional(),
});
