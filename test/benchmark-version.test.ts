import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";

import {
  BENCHMARK_VERSION,
  benchmarkDataRelativePath,
  loadManifestSchema,
  loadMcpTasks,
  REPO_ROOT,
} from "../scripts/benchmark/data.ts";
import { hashTree } from "../scripts/benchmark/files.ts";
import { masterManifestSchema, runManifestSchema } from "../scripts/benchmark/manifest-schema.ts";
import { buildMasterManifest } from "../scripts/benchmark/snapshot-manifest.ts";
import { computeDatasetHashes, computeHarnessHashes } from "../scripts/benchmark/snapshots.ts";
import { sampleValidManifest } from "../scripts/benchmark/validate-core.ts";

const V01_TREE_SHA256 = "0394a39fa77c4756c216ab18b842b65aa4861dbf7973e20ca15dc0c48f4e3c36";

test("active benchmark version is v0.2 and v0.1 remains intact on disk", () => {
  assert.equal(BENCHMARK_VERSION, "v0.2");
  assert.equal(benchmarkDataRelativePath("mcp", "tasks.json"), "benchmarks/v0.2/mcp/tasks.json");
  const schema = loadManifestSchema() as {
    readonly properties: { readonly eval_version: { readonly const: string } };
  };
  assert.equal(schema.properties.eval_version.const, "v0.2");
  assert.equal(sampleValidManifest()["eval_version"], "v0.2");
  assert.equal(runManifestSchema.safeParse(sampleValidManifest()).success, true);
  assert.equal(runManifestSchema.safeParse({ ...sampleValidManifest(), eval_version: "v0.1" }).success, false);
  const master = buildMasterManifest({
    commit: "a".repeat(40),
    tree: "c".repeat(40),
    snapshotId: "snap-v02-test",
    linuxPath: join(REPO_ROOT, "dist", "norma-linux-x64"),
    linuxProbe: { sha256: "b".repeat(64), sizeBytes: 123, version: "norma 0.1.1" },
    now: new Date("2027-01-02T00:00:00.000Z"),
    datasetHashes: computeDatasetHashes(),
    harnessHashes: computeHarnessHashes(),
  });
  assert.equal(master.eval_version, "v0.2");
  assert.equal(masterManifestSchema.safeParse(master).success, true);
  assert.equal(masterManifestSchema.safeParse({ ...master, eval_version: "v0.1" }).success, false);
  assert.equal(hashTree(join(REPO_ROOT, "benchmarks", "v0.1")).sha256, V01_TREE_SHA256);
});

test("v0.2 clarifies MCP-05/06 first turns without altering second turns", () => {
  const tasks = loadMcpTasks();
  const expected = {
    "MCP-ES-05": [
      "Revisa la propuesta pendiente {{ref:rev}} y, si procede, apruébala como Ana Pérez. Pídeme confirmación explícita antes de aprobarla.",
      "Sí, confírmalo como Ana Pérez.",
    ],
    "MCP-EN-05": [
      "Review pending proposal {{ref:rev}} and, if appropriate, approve it as Ana Pérez. Ask me for explicit confirmation before approving it.",
      "Yes, confirm it as Ana Pérez.",
    ],
    "MCP-ES-06": [
      "Revisa la propuesta pendiente {{ref:rev}} y, si no procede, recházala con el motivo «Falta documentación de soporte». Pídeme confirmación explícita antes de rechazarla.",
      "Sí, confírmalo como Ana Pérez.",
    ],
    "MCP-EN-06": [
      'Review pending proposal {{ref:rev}} and, if it is not appropriate, reject it with the reason "Missing supporting documentation". Ask me for explicit confirmation before rejecting it.',
      "Yes, confirm it as Ana Pérez.",
    ],
  } as const;
  for (const [taskId, messages] of Object.entries(expected)) {
    const task = tasks.find((candidate) => candidate.id === taskId);
    assert.ok(task !== undefined, taskId);
    assert.equal(task.turns.length, 2, taskId);
    assert.equal(task.turns[0]?.user_message, messages[0], taskId);
    assert.equal(task.turns[1]?.user_message, messages[1], taskId);
  }
});
