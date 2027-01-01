import os from "node:os";

export function latencyEnvironment(): Readonly<Record<string, unknown>> {
  const cpu = os.cpus()[0];
  return {
    harness_node: process.version.slice(1),
    os: os.type(),
    platform: process.platform,
    kernel: os.release(),
    arch: os.arch(),
    cpu_model: cpu?.model ?? "unknown",
    cpu_count: os.cpus().length,
    total_memory_bytes: os.totalmem(),
  };
}
