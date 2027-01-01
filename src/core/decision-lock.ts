import { err, NormaError, ok, type Result } from "#core/result.ts";
import {
  createLockFileExclusive,
  createLockToken,
  currentTimeMs,
  DEFAULT_LOCK_STALE_MS,
  DEFAULT_LOCK_TIMEOUT_MS,
  prepareDecisionLockPath,
  readLockFileState,
  unlinkQuietly,
  type LockFileState,
} from "#core/store.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, type WorkspacePaths } from "#core/types.ts";

const LOCK_RETRY_MS = 20;
const LOCK_UNREADABLE_GRACE_MS = 1_000;

export interface DecisionLockOptions {
  readonly timeoutMs?: number | undefined;
  readonly staleMs?: number | undefined;
}

export interface DecisionLock {
  readonly path: string;
  readonly token: string;
}

interface LockOwner {
  readonly pid: number;
  readonly token: string | undefined;
}

const heldLocks = new Map<string, string>();
let exitHookInstalled = false;

function errnoCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  const code = error.code;
  return typeof code === "string" ? code : undefined;
}

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errnoCode(error) === "EPERM";
  }
}

function parseLockContent(content: string): LockOwner | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
  if (typeof parsed !== "object" || parsed === null || !("pid" in parsed)) {
    return undefined;
  }
  if (typeof parsed.pid !== "number") {
    return undefined;
  }
  const token = "token" in parsed ? parsed.token : undefined;
  return { pid: parsed.pid, token: typeof token === "string" ? token : undefined };
}

function lockStateIsStale(state: LockFileState, staleMs: number, nowMs: number): boolean {
  const ageMs = nowMs - state.mtimeMs;
  if (ageMs > staleMs) {
    return true;
  }
  const parsed = parseLockContent(state.content);
  if (parsed === undefined) {
    return ageMs > LOCK_UNREADABLE_GRACE_MS;
  }
  if (parsed.pid === process.pid) {
    return false;
  }
  return !isProcessAlive(parsed.pid);
}

function removeStaleLock(lockPath: string, staleMs: number): boolean {
  const observed = readLockFileState(lockPath);
  if (observed === undefined || !lockStateIsStale(observed, staleMs, currentTimeMs())) {
    return false;
  }
  const current = readLockFileState(lockPath);
  if (current === undefined || current.content !== observed.content || current.mtimeMs !== observed.mtimeMs) {
    return false;
  }
  return unlinkQuietly(lockPath);
}

function lockFileOwnedBy(lockPath: string, token: string): boolean {
  const state = readLockFileState(lockPath);
  if (state === undefined) {
    return false;
  }
  return parseLockContent(state.content)?.token === token;
}

function sleepSync(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

function installExitHook(): void {
  if (exitHookInstalled) {
    return;
  }
  exitHookInstalled = true;
  process.on("exit", () => {
    for (const [lockPath, token] of heldLocks) {
      if (lockFileOwnedBy(lockPath, token)) {
        unlinkQuietly(lockPath);
      }
    }
    heldLocks.clear();
  });
}

export function acquireDecisionLock(paths: WorkspacePaths, options: DecisionLockOptions = {}): Result<DecisionLock> {
  const timeoutMs = Math.max(0, options.timeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS);
  const staleMs = Math.max(0, options.staleMs ?? DEFAULT_LOCK_STALE_MS);
  const lockPath = prepareDecisionLockPath(paths);
  const deadline = currentTimeMs() + timeoutMs;
  const token = createLockToken();
  installExitHook();
  while (true) {
    if (createLockFileExclusive(lockPath, JSON.stringify({ pid: process.pid, token }))) {
      heldLocks.set(lockPath, token);
      return ok({ path: lockPath, token });
    }
    if (removeStaleLock(lockPath, staleMs)) {
      continue;
    }
    if (readLockFileState(lockPath) === undefined) {
      continue;
    }
    const remaining = deadline - currentTimeMs();
    if (remaining <= 0) {
      return err(new NormaError(ERROR_CODES.lockBusy, { [ERROR_PARAM_KEYS.timeoutMs]: timeoutMs }));
    }
    sleepSync(Math.min(LOCK_RETRY_MS, remaining));
  }
}

export function releaseDecisionLock(lock: DecisionLock): void {
  if (heldLocks.get(lock.path) === lock.token) {
    heldLocks.delete(lock.path);
  }
  if (lockFileOwnedBy(lock.path, lock.token)) {
    unlinkQuietly(lock.path);
  }
}
