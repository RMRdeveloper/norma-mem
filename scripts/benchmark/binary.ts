import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { basename, delimiter, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { performance } from "node:perf_hooks";

import { REPO_ROOT } from "./data.ts";
import { environmentError } from "./errors.ts";
import { sha256File, toPosix } from "./files.ts";
import {
  assertWorkspaceGuard,
  isInsideOrEqual,
  type GuardedWorkspaceInfo,
  type WorkspaceGuardInput,
} from "./workspace-guard.ts";

export const EXPECTED_NORMA_VERSION = "norma 0.1.1";
export const FAULT_ENV_KEY = "NORMA_TEST_FAULT";
export const FAULT_VALUES: readonly string[] = ["decision:after-rule", "decision:after-ledger"];

export interface BinarySpec {
  readonly source: "snapshot" | "dev";
  readonly name: string;
  readonly execPath: string;
  readonly prefixArgs: readonly string[];
  readonly binaryPath: string;
  readonly binaryPathRecord: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly version: string;
}

export interface CliResult {
  readonly argv: readonly string[];
  readonly exitCode: number | null;
  readonly signal: string | null;
  readonly timedOut: boolean;
  readonly stdout: string;
  readonly stderr: string;
  readonly durationMs: number;
}

export interface CliRunOptions {
  readonly cwd: string;
  readonly args: readonly string[];
  readonly input?: string;
  readonly extraEnv?: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
}

const JS_EXTENSIONS = new Set([".cjs", ".mjs", ".js"]);

function recordedPath(absolutePath: string, root: string = REPO_ROOT): string {
  const realRoot = resolve(root);
  const resolved = resolve(absolutePath);
  if (isInsideOrEqual(resolved, realRoot)) {
    return toPosix(relative(realRoot, resolved));
  }
  return basename(resolved);
}

function applyExtraEnv(env: NodeJS.ProcessEnv, extra: Readonly<Record<string, string>> | undefined): void {
  if (extra === undefined) {
    return;
  }
  for (const [key, value] of Object.entries(extra)) {
    if (key !== FAULT_ENV_KEY || !FAULT_VALUES.includes(value)) {
      throw environmentError("invalid_extra_env", `Unsupported child environment override: ${key}`);
    }
    env[key] = value;
  }
}

function buildControlledEnv(pathDirectory: string, extra?: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  const allowedKeys =
    process.platform === "win32"
      ? ["SystemRoot", "windir", "ComSpec", "PATHEXT", "TEMP", "TMP", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE"]
      : ["TMPDIR", "LANG", "LC_ALL"];
  for (const key of allowedKeys) {
    const value = process.env[key];
    if (value !== undefined) {
      env[key] = value;
    }
  }
  const systemRoot = process.env["SystemRoot"] ?? "C:\\Windows";
  const systemPath =
    process.platform === "win32"
      ? [join(systemRoot, "System32"), systemRoot].join(delimiter)
      : "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
  env["PATH"] = [pathDirectory, systemPath].join(delimiter);
  env["TZ"] = "UTC";
  if (process.platform !== "win32") {
    env["LANG"] = "C.UTF-8";
  }
  applyExtraEnv(env, extra);
  return env;
}

export function createControlledEnv(binary: BinarySpec, extra?: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  return buildControlledEnv(dirname(binary.binaryPath), extra);
}

function runVersionProbe(execPath: string, prefixArgs: readonly string[]): string {
  const target = prefixArgs[0] ?? execPath;
  const probe = spawnSync(execPath, [...prefixArgs, "--version"], {
    encoding: "utf8",
    timeout: 15000,
    env: buildControlledEnv(dirname(target)),
  });
  if (probe.error !== undefined) {
    const code = (probe.error as NodeJS.ErrnoException).code ?? probe.error.message;
    throw environmentError("binary_unusable", `Could not start binary: ${code}`);
  }
  if (probe.status !== 0) {
    throw environmentError("binary_unusable", `Binary --version exited with ${String(probe.status)}`);
  }
  return `${probe.stdout ?? ""}`.trim();
}

function assertExpectedVersion(version: string): void {
  if (version !== EXPECTED_NORMA_VERSION) {
    throw environmentError("binary_version_mismatch", `Expected ${EXPECTED_NORMA_VERSION}, got ${version}`);
  }
}

export function verifyBinarySpec(binary: BinarySpec): BinarySpec {
  if (!existsSync(binary.binaryPath)) {
    throw environmentError("binary_missing", `Binary not found: ${binary.binaryPathRecord}`);
  }
  const size = statSync(binary.binaryPath).size;
  const digest = sha256File(binary.binaryPath);
  if (size !== binary.sizeBytes || digest !== binary.sha256) {
    throw environmentError(
      "binary_hash_mismatch",
      `Binary changed since it was registered: ${binary.binaryPathRecord}`,
    );
  }
  assertExpectedVersion(runVersionProbe(binary.execPath, binary.prefixArgs));
  return binary;
}

export function createDevBinary(binaryArg?: string, root: string = REPO_ROOT): BinarySpec {
  const absolute =
    binaryArg === undefined ? join(root, "dist", "norma.cjs") : isAbsolute(binaryArg) ? binaryArg : resolve(binaryArg);
  if (!existsSync(absolute)) {
    throw environmentError("binary_missing", `Development binary not found: ${recordedPath(absolute, root)}`);
  }
  const isJs = JS_EXTENSIONS.has(extname(absolute).toLowerCase());
  const execPath = isJs ? process.execPath : absolute;
  const prefixArgs = isJs ? [absolute] : [];
  const version = runVersionProbe(execPath, prefixArgs);
  assertExpectedVersion(version);
  return {
    source: "dev",
    name: basename(absolute),
    execPath,
    prefixArgs,
    binaryPath: absolute,
    binaryPathRecord: recordedPath(absolute, root),
    sha256: sha256File(absolute),
    sizeBytes: statSync(absolute).size,
    version,
  };
}

export function createSnapshotBinary(snapshotDir: string): BinarySpec {
  const preferred = process.platform === "win32" ? "norma.exe" : "norma";
  const alternate = process.platform === "win32" ? "norma" : "norma.exe";
  const candidates = [join(snapshotDir, "bin", preferred), join(snapshotDir, "bin", alternate)];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) {
    throw environmentError("snapshot_binary_missing", "Snapshot binary is missing");
  }
  const version = runVersionProbe(found, []);
  assertExpectedVersion(version);
  return {
    source: "snapshot",
    name: basename(found),
    execPath: found,
    prefixArgs: [],
    binaryPath: found,
    binaryPathRecord: recordedPath(found),
    sha256: sha256File(found),
    sizeBytes: statSync(found).size,
    version,
  };
}

export class BinaryVerifier {
  private readonly verified = new Set<string>();

  ensure(binary: BinarySpec): void {
    const key = `${binary.source}:${binary.binaryPath}:${binary.sha256}`;
    if (this.verified.has(key)) {
      return;
    }
    verifyBinarySpec(binary);
    this.verified.add(key);
  }
}

interface CliCapture {
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

function wireCliChild(
  child: ChildProcessWithoutNullStreams,
  capture: CliCapture,
  finish: (exitCode: number | null, signal: NodeJS.Signals | null) => void,
): void {
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    capture.stdout += chunk;
  });
  child.stderr.on("data", (chunk: string) => {
    capture.stderr += chunk;
  });
  child.on("error", (error) => {
    capture.stderr += error.message;
    finish(null, null);
  });
  child.on("close", (code, signal) => finish(code, signal));
}

function spawnCli(
  binary: BinarySpec,
  options: CliRunOptions,
  env: NodeJS.ProcessEnv,
  started: number,
): Promise<CliResult> {
  const timeoutMs = options.timeoutMs ?? 30000;
  return new Promise<CliResult>((resolvePromise) => {
    const child = spawn(binary.execPath, [...binary.prefixArgs, ...options.args], {
      cwd: options.cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const capture: CliCapture = { stdout: "", stderr: "", timedOut: false };
    let settled = false;
    const finish = (exitCode: number | null, signal: NodeJS.Signals | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        argv: options.args,
        exitCode,
        signal,
        timedOut: capture.timedOut,
        stdout: capture.stdout,
        stderr: capture.stderr,
        durationMs: performance.now() - started,
      });
    };
    const timer = setTimeout(() => {
      capture.timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    wireCliChild(child, capture, finish);
    if (options.input !== undefined) {
      child.stdin.write(options.input);
    }
    child.stdin.end();
  });
}

export function runCliRaw(binary: BinarySpec, options: CliRunOptions): Promise<CliResult> {
  const started = performance.now();
  const env = createControlledEnv(binary, options.extraEnv);
  return spawnCli(binary, options, env, started);
}

export async function runGuardedCli(
  verifier: BinaryVerifier,
  binary: BinarySpec,
  guardInput: WorkspaceGuardInput,
  options: CliRunOptions,
): Promise<CliResult & { readonly guard: GuardedWorkspaceInfo }> {
  const effectiveCwd = resolve(options.cwd ?? guardInput.cwd ?? guardInput.workspaceRoot);
  const guard = assertWorkspaceGuard({ ...guardInput, cwd: effectiveCwd });
  verifier.ensure(binary);
  const result = await runCliRaw(binary, { ...options, cwd: effectiveCwd });
  return { ...result, guard };
}

export function expectCliSuccess(result: CliResult, label: string): CliResult {
  if (result.exitCode !== 0 || result.stderr !== "") {
    throw environmentError(
      "fixture_command_failed",
      `${label} failed with exit ${String(result.exitCode)}${result.timedOut ? " (timeout)" : ""}: ${result.stderr.slice(0, 300)}`,
    );
  }
  return result;
}
