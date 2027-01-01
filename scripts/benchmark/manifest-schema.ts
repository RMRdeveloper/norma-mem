import { z } from "zod";

const HEX64 = /^[0-9a-f]{64}$/u;
const HEX40 = /^[0-9a-f]{40}$/u;
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/u;

const hex64Schema = z.string().regex(HEX64, "expected 64 lowercase hex characters");
const hexMapSchema = z.record(z.string().min(1), hex64Schema);
const nonEmptyHexMapSchema = hexMapSchema.refine((value) => Object.keys(value).length > 0, "map must not be empty");

export const localeSchema = z.enum(["es", "en-US"]);
export const blockSchema = z.enum(["search", "integrity", "agents", "mcp-tools", "proposal-language", "fluency"]);
export const dshBlockSchema = z.enum(["agents", "mcp-tools", "proposal-language", "fluency"]);
export const modeSchema = z.enum(["full", "golden_only"]);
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

export const sanitizationSchema = z.strictObject({
  applied: z.boolean(),
  rules: z.array(z.string().min(1)),
  replacements_count: z.number().int().min(0),
  files: z.record(z.string().min(1), hex64Schema).optional(),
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

export const masterManifestSchema = z.strictObject({
  schema_version: z.literal(1),
  snapshot_id: z.string().min(1),
  created_at: z.string().datetime(),
  eval_version: z.literal("v0.1"),
  package_version: z.literal("0.1.1"),
  git_commit: z.string().regex(HEX40),
  git_tree: z.string().regex(HEX40),
  git_dirty: z.literal(false),
  dataset_sha256: nonEmptyHexMapSchema,
  harness_sha256: nonEmptyHexMapSchema,
  binaries: z.array(binaryEntrySchema).min(1),
  environment: z.strictObject({
    harness_node: z.string().min(1),
    os: z.string().min(1),
    kernel: z.string().min(1),
    arch: z.string().min(1),
    platform: z.string().min(1).optional(),
  }),
  overlays: z.array(overlayEntrySchema),
  dsh: dshConfigSchema,
  open_decisions: z.array(z.string()),
});

const gateSchema = z.strictObject({
  pass: z.boolean(),
  failures: z.array(z.string()),
});

const dshManifestSchema = z.strictObject({
  dsh_version: z.string().min(1),
  dsh_profile: z.literal("headless"),
  host: z.string().min(1).nullable().optional(),
  models: z.array(modelEntrySchema),
  open_decisions: z.array(z.string()).optional(),
});

export const runManifestBaseSchema = z.strictObject({
  schema_version: z.literal(1),
  run_id: z.string().regex(RUN_ID),
  eval_version: z.literal("v0.1"),
  block: blockSchema,
  mode: modeSchema,
  evidence_eligible: z.boolean(),
  dev: z.boolean(),
  dataset_split: z.enum(["all", "dev"]),
  simulated_user: z.boolean(),
  date_started: z.string().datetime(),
  date_finished: z.string().datetime(),
  operator: z.string().min(1),
  snapshot_id: z.string().min(1).nullable(),
  git_commit: z.string().regex(HEX40),
  git_tree: z.string().regex(HEX40),
  git_dirty: z.literal(false),
  binary_source: z.enum(["snapshot", "dev"]),
  binary_name: z.string().min(1),
  binary_sha256: hex64Schema,
  binary_size_bytes: z.number().int().min(0),
  binary_version: z.literal("norma 0.1.1"),
  os: z.string().min(1),
  arch: z.string().min(1),
  node_version: z.string().min(1),
  harness_node_version: z.string().min(1),
  dataset_sha256: nonEmptyHexMapSchema,
  rubric_sha256: hexMapSchema,
  harness_sha256: nonEmptyHexMapSchema,
  overlays: z.array(overlayEntrySchema),
  overlay_id: z.string().min(1).optional(),
  patch_sha256: hex64Schema.optional(),
  seed: z.number().int().nullable().optional(),
  repetitions: z.number().int().min(1),
  result_files: z.array(z.string().min(1)),
  report_path: z.string().min(1),
  limitations: z.array(z.string()),
  status: z.enum(["completed", "failed"]),
  error: z.string().nullable().optional(),
  models: z.array(modelEntrySchema),
  dsh: dshManifestSchema.nullable().optional(),
  gate: gateSchema,
  counts: z.record(z.string().min(1), z.number()),
  dsh_version: z.string().min(1).optional(),
  dsh_profile: z.literal("headless").optional(),
  session_ids: z.array(z.string().min(1)).optional(),
  mcp_server_args: z.array(z.string()).optional(),
  locale: localeSchema.optional(),
  model: modelEntrySchema.optional(),
  prompts_sha256: hexMapSchema.optional(),
  instructions_sha256: hexMapSchema.optional(),
  exposed_tools: z.array(z.string()).optional(),
  sanitization: sanitizationSchema.optional(),
  external_changes: z.array(z.record(z.string(), z.unknown())).optional(),
  rubric_scores_file: z.string().min(1).optional(),
  rubric_scores_sha256: hex64Schema.optional(),
  fixture_resolved: z.string().min(1).optional(),
  prepared_tasks: z.array(z.record(z.string(), z.unknown())).optional(),
});

const DSH_BLOCKS = new Set(["agents", "mcp-tools", "proposal-language", "fluency"]);

type ManifestShape = z.infer<typeof runManifestBaseSchema>;

function modeIssues(manifest: ManifestShape): readonly string[] {
  const issues: string[] = [];
  if (manifest.mode === "golden_only" && manifest.block !== "proposal-language") {
    issues.push("golden_only is only valid for proposal-language");
  }
  if (manifest.dev && manifest.evidence_eligible) {
    issues.push("dev runs must set evidence_eligible false");
  }
  if (manifest.dev) {
    if (manifest.binary_source !== "dev") {
      issues.push("dev runs must use binary_source dev");
    }
    if (manifest.limitations.length === 0) {
      issues.push("dev runs require non-empty limitations");
    }
  }
  if (!manifest.dev) {
    if (manifest.snapshot_id === null) {
      issues.push("official runs require snapshot_id");
    }
    if (manifest.binary_source !== "snapshot") {
      issues.push("official runs must use binary_source snapshot");
    }
  }
  if (manifest.block === "search" && manifest.dev && manifest.dataset_split !== "dev") {
    issues.push("dev search runs require dataset_split dev");
  }
  if (manifest.block === "integrity" && manifest.dataset_split !== "all") {
    issues.push("integrity runs require dataset_split all");
  }
  if (!manifest.dev && manifest.dataset_split !== "all") {
    issues.push("official runs require dataset_split all");
  }
  return issues;
}

function goldenIssues(manifest: ManifestShape): readonly string[] {
  if (manifest.mode !== "golden_only") {
    return [];
  }
  const issues: string[] = [];
  if (manifest.simulated_user) {
    issues.push("golden_only requires simulated_user false");
  }
  if (manifest.evidence_eligible) {
    issues.push("golden_only requires evidence_eligible false");
  }
  if (manifest.limitations.length === 0) {
    issues.push("golden_only requires non-empty limitations");
  }
  return issues;
}

function simulationIssues(manifest: ManifestShape): readonly string[] {
  const expectsSimulatedUser =
    (manifest.block === "mcp-tools" || manifest.block === "fluency" || manifest.block === "proposal-language") &&
    manifest.mode === "full";
  if (manifest.simulated_user !== expectsSimulatedUser) {
    return [`simulated_user must be ${String(expectsSimulatedUser)} for ${manifest.block}/${manifest.mode}`];
  }
  return [];
}

function deterministicIssues(manifest: ManifestShape): readonly string[] {
  if (manifest.block !== "search" && manifest.block !== "integrity") {
    return [];
  }
  if (manifest.models.length > 0 || (manifest.dsh !== null && manifest.dsh !== undefined)) {
    return ["deterministic blocks require empty models and no dsh"];
  }
  return [];
}

function dshCompletionIssues(manifest: ManifestShape): readonly string[] {
  if (!DSH_BLOCKS.has(manifest.block) || manifest.status !== "completed" || manifest.mode === "golden_only") {
    return [];
  }
  const issues: string[] = [];
  const required: readonly [string, unknown][] = [
    ["dsh_version", manifest.dsh_version],
    ["dsh_profile", manifest.dsh_profile],
    ["session_ids", manifest.session_ids],
    ["overlay_id", manifest.overlay_id],
    ["patch_sha256", manifest.patch_sha256],
    ["model", manifest.model],
    ["locale", manifest.locale],
    ["prompts_sha256", manifest.prompts_sha256],
    ["instructions_sha256", manifest.instructions_sha256],
    ["exposed_tools", manifest.exposed_tools],
    ["sanitization", manifest.sanitization],
    ["rubric_scores_file", manifest.rubric_scores_file],
    ["rubric_scores_sha256", manifest.rubric_scores_sha256],
    ["fixture_resolved", manifest.fixture_resolved],
  ];
  for (const [name, value] of required) {
    if (value === undefined || value === null) {
      issues.push(`completed DSH manifest requires ${name}`);
    }
  }
  if (manifest.overlays.length === 0) {
    issues.push("completed DSH manifest requires ordered overlays");
  }
  if (Object.keys(manifest.rubric_sha256).length === 0) {
    issues.push("completed DSH manifest requires rubric_sha256");
  }
  return issues;
}

function refinementIssues(manifest: ManifestShape): readonly string[] {
  return [
    ...modeIssues(manifest),
    ...goldenIssues(manifest),
    ...simulationIssues(manifest),
    ...deterministicIssues(manifest),
    ...dshCompletionIssues(manifest),
  ];
}

export const runManifestSchema = runManifestBaseSchema.superRefine((manifest, ctx) => {
  for (const message of refinementIssues(manifest)) {
    ctx.addIssue({ code: "custom", message });
  }
});

export function generateManifestSchemaJson(): unknown {
  return z.toJSONSchema(runManifestBaseSchema, { io: "input" });
}

export type RunManifest = z.infer<typeof runManifestBaseSchema>;
export type MasterManifest = z.infer<typeof masterManifestSchema>;
