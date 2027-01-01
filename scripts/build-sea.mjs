import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const MINIMUM_NODE_MAJOR = 26;
const REFERENCE_NODE_VERSION = "26.15.1";
const LINUX_PLATFORM = "linux";
const WINDOWS_PLATFORM = "win32";
const SUPPORTED_ARCH = "x64";
const REPO_ROOT = resolve(import.meta.dirname, "..");
const CACHE_DIR = join(REPO_ROOT, ".cache");
const SEA_CONFIG_PATH = join(CACHE_DIR, "sea-config.json");
const BUNDLE_RELATIVE_PATH = "dist/norma.cjs";
const PLATFORM_OUTPUTS = Object.freeze({
  [LINUX_PLATFORM]: "dist/norma-linux-x64",
  [WINDOWS_PLATFORM]: "dist/norma-win-x64.exe",
});

function parseNodeMajor() {
  const [majorText] = process.versions.node.split(".");
  const major = Math.trunc(Number(majorText ?? ""));
  if (!Number.isInteger(major)) {
    throw new TypeError(`Unable to interpret Node version ${process.versions.node}.`);
  }
  return major;
}

function assertSupportedNode(major) {
  if (major < MINIMUM_NODE_MAJOR) {
    throw new Error(
      `Node ${MINIMUM_NODE_MAJOR} or newer (reference ${REFERENCE_NODE_VERSION}) is required to build the SEA; found ${process.version}. On Linux/WSL run ./scripts/build.sh, or install Node ${REFERENCE_NODE_VERSION} and run npm run build:sea.`,
    );
  }
}

function resolveOutputPath() {
  const outputPath = PLATFORM_OUTPUTS[process.platform];
  if (outputPath === undefined) {
    throw new Error(`SEA builds support linux and win32 only (current platform: ${process.platform}).`);
  }
  if (process.arch !== SUPPORTED_ARCH) {
    throw new Error(`SEA builds support x64 only (current architecture: ${process.arch}).`);
  }
  return outputPath;
}

function ensureOutputDirectory(outputRelativePath) {
  mkdirSync(dirname(join(REPO_ROOT, outputRelativePath)), { recursive: true });
}

function runBundle() {
  const bundleResult =
    process.platform === WINDOWS_PLATFORM
      ? spawnSync("npm run bundle", { cwd: REPO_ROOT, stdio: "inherit", shell: true })
      : spawnSync("npm", ["run", "bundle"], { cwd: REPO_ROOT, stdio: "inherit" });
  if (bundleResult.error !== undefined) {
    throw new Error(`Could not run npm run bundle: ${bundleResult.error.message}`, {
      cause: bundleResult.error,
    });
  }
  if (bundleResult.status !== 0) {
    throw new Error(`npm run bundle failed with exit code ${bundleResult.status ?? "unknown"}.`);
  }
}

function writeSeaConfig(outputRelativePath) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const config = {
    main: BUNDLE_RELATIVE_PATH,
    output: outputRelativePath,
    disableExperimentalSEAWarning: true,
    useCodeCache: true,
    useSnapshot: false,
  };
  writeFileSync(SEA_CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

function runBuildSea() {
  const buildResult = spawnSync(process.execPath, [`--build-sea=${SEA_CONFIG_PATH}`], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  if (buildResult.error !== undefined) {
    throw new Error(`Could not run node --build-sea: ${buildResult.error.message}`, {
      cause: buildResult.error,
    });
  }
  if (buildResult.status !== 0) {
    if (buildResult.stderr !== "") {
      process.stderr.write(buildResult.stderr);
    }
    throw new Error(`node --build-sea failed with exit code ${buildResult.status ?? "unknown"}.`);
  }
}

function finalizeSeaOutput(outputRelativePath) {
  const outputPath = join(REPO_ROOT, outputRelativePath);
  if (!existsSync(outputPath)) {
    throw new Error(`Expected SEA output was not created: ${outputRelativePath}`);
  }
  if (process.platform !== WINDOWS_PLATFORM) {
    chmodSync(outputPath, 0o755);
  }
  return statSync(outputPath).size;
}

function reportBuildSummary({ bundleMs, seaMs, outputRelativePath, sizeBytes }) {
  process.stdout.write(
    `bundle: ${(bundleMs / 1000).toFixed(2)} s\nsea: ${(seaMs / 1000).toFixed(2)} s\noutput: ${outputRelativePath} (${sizeBytes} bytes, ${(sizeBytes / (1024 * 1024)).toFixed(1)} MiB)\n`,
  );
}

function main() {
  assertSupportedNode(parseNodeMajor());
  const outputRelativePath = resolveOutputPath();
  ensureOutputDirectory(outputRelativePath);
  const bundleStartedAt = performance.now();
  runBundle();
  const bundleMs = performance.now() - bundleStartedAt;
  writeSeaConfig(outputRelativePath);
  const seaStartedAt = performance.now();
  runBuildSea();
  const sizeBytes = finalizeSeaOutput(outputRelativePath);
  const seaMs = performance.now() - seaStartedAt;
  reportBuildSummary({
    bundleMs,
    seaMs,
    outputRelativePath,
    sizeBytes,
  });
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`build:sea failed: ${message}\n`);
  process.exitCode = 1;
}
