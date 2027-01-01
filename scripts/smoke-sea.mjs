import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { smokeCliLocale } from "./smoke/cli-flow.mjs";
import { smokeMcpLocale } from "./smoke/mcp-flow.mjs";
import { LOCALES, createChildEnv, verifyNodeIsHidden } from "./smoke/support.mjs";

function resolveBinaryFromArgs() {
  const binaryArg = process.argv[2];
  if (binaryArg === undefined || binaryArg === "") {
    throw new Error("Usage: node scripts/smoke-sea.mjs <path-to-sea-binary>");
  }
  const binaryPath = resolve(process.cwd(), binaryArg);
  if (!existsSync(binaryPath)) {
    throw new Error(`SEA binary not found: ${binaryArg}`);
  }
  return { binaryPath, binaryArg };
}

function createSmokeWorkspace() {
  const workRoot = mkdtempSync(join(tmpdir(), "norma-sea-smoke-"));
  const emptyBinDir = join(workRoot, "empty-path");
  mkdirSync(emptyBinDir);
  return { workRoot, env: createChildEnv(emptyBinDir) };
}

function runSmokeSuite({ binaryPath, workRoot, env }) {
  verifyNodeIsHidden(env);
  for (const locale of LOCALES) {
    smokeCliLocale({ binaryPath, workRoot, env, locale });
  }
  for (const locale of LOCALES) {
    smokeMcpLocale({ binaryPath, workRoot, env, locale });
  }
}

function reportSmokePassed(binaryArg) {
  process.stdout.write(`SEA smoke passed for ${binaryArg}: CLI and MCP in es and en-US without Node on PATH.\n`);
}

function main() {
  delete process.env.NODE_V8_COVERAGE;
  const { binaryPath, binaryArg } = resolveBinaryFromArgs();
  const { workRoot, env } = createSmokeWorkspace();
  try {
    runSmokeSuite({ binaryPath, workRoot, env });
  } finally {
    rmSync(workRoot, { recursive: true, force: true });
  }
  reportSmokePassed(binaryArg);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`SEA smoke failed: ${message}\n`);
  process.exitCode = 1;
}
