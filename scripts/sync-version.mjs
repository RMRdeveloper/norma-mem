import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
const VERSION_TARGETS = Object.freeze({
  "src/core/types.ts": [/(export const APP_VERSION = ")([^"]+)(";)/u],
  "scripts/smoke/support.mjs": [/(export const EXPECTED_APP_VERSION = ")([^"]+)(";)/u],
  "test/result.test.ts": [/(assert\.equal\(APP_VERSION, ")([^"]+)("\);)/u],
  "test/protocol-smoke.test.ts": [
    /(assert\.equal\(initialized\.serverInfo\.version, ")([^"]+)("\);)/u,
    /(stdout: "norma )([^"\\]+)(\\n", stderr: "")/u,
  ],
});

function readManifestVersion() {
  const manifest = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
  if (typeof manifest !== "object" || manifest === null || typeof manifest.version !== "string") {
    throw new TypeError("package.json has no string version.");
  }
  if (!SEMVER_PATTERN.test(manifest.version)) {
    throw new TypeError(`package.json version is not semver: ${manifest.version}`);
  }
  return manifest.version;
}

function syncFile(relativePath, patterns, version) {
  const absolutePath = join(REPO_ROOT, relativePath);
  let content = readFileSync(absolutePath, "utf8");
  for (const pattern of patterns) {
    if (!pattern.test(content)) {
      throw new Error(`Expected version pattern not found in ${relativePath}: ${String(pattern)}`);
    }
    content = content.replace(pattern, (_match, prefix, _previousVersion, suffix) => `${prefix}${version}${suffix}`);
  }
  writeFileSync(absolutePath, content, "utf8");
}

function main() {
  const version = readManifestVersion();
  const targets = Object.entries(VERSION_TARGETS);
  for (const [relativePath, patterns] of targets) {
    syncFile(relativePath, patterns, version);
  }
  process.stdout.write(`version synced: ${version} (${targets.length} files)\n`);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`sync-version failed: ${message}\n`);
  process.exitCode = 1;
}
