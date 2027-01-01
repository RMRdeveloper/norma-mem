import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

import { CONFLICT_REASONS } from "#core/reasons.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import { parseProposalId, proposalFileName, ruleFileName } from "#core/rules.ts";
import { ERROR_CODES, ERROR_PARAM_KEYS, type ProposalId, type RuleId, type WorkspacePaths } from "#core/types.ts";

const MARKDOWN_EXTENSION = ".md";
const DECISION_LOCK_FILE = ".decision.lock";
const DECISION_JOURNAL_FILE = ".decision-pending.json";

export const DEFAULT_LOCK_TIMEOUT_MS = 10_000;
export const DEFAULT_LOCK_STALE_MS = 30_000;

export interface StoredFile {
  readonly name: string;
  readonly path: string;
  readonly content: string;
}

export interface LockFileState {
  readonly content: string;
  readonly mtimeMs: number;
}

export function errnoCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  const code = error.code;
  return typeof code === "string" ? code : undefined;
}

function compareNames(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function listMarkdownFiles(directory: string): readonly StoredFile[] {
  if (!existsSync(directory)) {
    return [];
  }
  const entries = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(MARKDOWN_EXTENSION))
    .toSorted((left, right) => compareNames(left.name, right.name));
  return entries.map((entry) => {
    const filePath = join(directory, entry.name);
    return {
      name: entry.name,
      path: filePath,
      content: readFileSync(filePath, "utf8"),
    };
  });
}

function removeTemporaryFile(temporaryPath: string, operationError: unknown): never {
  let cleanupFailure: unknown;
  try {
    unlinkSync(temporaryPath);
  } catch (error) {
    cleanupFailure = error;
  }
  if (cleanupFailure !== undefined && errnoCode(cleanupFailure) !== "ENOENT") {
    const detail = cleanupFailure instanceof Error ? cleanupFailure.message : String(cleanupFailure);
    throw new Error(`Atomic write failed and temporary file cleanup failed: ${detail}`, {
      cause: operationError,
    });
  }
  if (operationError instanceof Error) {
    throw operationError;
  }
  throw new Error("Atomic write failed", { cause: operationError });
}

function writeFileAtomic(targetPath: string, content: string): void {
  mkdirSync(dirname(targetPath), { recursive: true });
  const temporaryPath = join(
    dirname(targetPath),
    `.${basename(targetPath)}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`,
  );
  try {
    writeFileSync(temporaryPath, content, { encoding: "utf8", flag: "wx" });
    renameSync(temporaryPath, targetPath);
  } catch (error) {
    removeTemporaryFile(temporaryPath, error);
  }
}

export function unlinkIfExists(filePath: string): boolean {
  try {
    unlinkSync(filePath);
    return true;
  } catch (error) {
    if (errnoCode(error) === "ENOENT") {
      return false;
    }
    throw error;
  }
}

function proposalSequenceNumbers(proposalsDir: string): readonly number[] {
  if (!existsSync(proposalsDir)) {
    return [];
  }
  const sequences: number[] = [];
  for (const entry of readdirSync(proposalsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(MARKDOWN_EXTENSION)) {
      continue;
    }
    const stem = entry.name.slice(0, -MARKDOWN_EXTENSION.length);
    const parsed = parseProposalId(stem);
    if (!parsed.ok) {
      continue;
    }
    const sequence = Number(stem.slice(2));
    if (Number.isSafeInteger(sequence)) {
      sequences.push(sequence);
    }
  }
  return sequences;
}

export function listRuleFiles(paths: WorkspacePaths): readonly StoredFile[] {
  return listMarkdownFiles(paths.rulesDir);
}

export function listProposalFiles(paths: WorkspacePaths): readonly StoredFile[] {
  return listMarkdownFiles(paths.proposalsDir);
}

export function readExternalTextFile(filePath: string): string {
  return readFileSync(filePath, "utf8");
}

export function ruleFileExists(paths: WorkspacePaths, id: RuleId): boolean {
  return existsSync(join(paths.rulesDir, ruleFileName(id)));
}

export function readLedgerLines(paths: WorkspacePaths): readonly string[] {
  if (!existsSync(paths.ledgerPath)) {
    return [];
  }
  const content = readFileSync(paths.ledgerPath, "utf8").replaceAll(/\r\n?/gu, "\n");
  if (content === "") {
    return [];
  }
  const lines = content.split("\n");
  if (lines.at(-1) === "") {
    lines.pop();
  }
  return lines;
}

export function appendLedgerLine(paths: WorkspacePaths, line: string): void {
  if (line === "" || /[\r\n]/u.test(line)) {
    throw new Error("Ledger entries must be a single non-empty line");
  }
  mkdirSync(paths.normaDir, { recursive: true });
  appendFileSync(paths.ledgerPath, `${line}\n`, { encoding: "utf8" });
}

export function writeRuleAtomic(paths: WorkspacePaths, id: RuleId, markdown: string): void {
  writeFileAtomic(join(paths.rulesDir, ruleFileName(id)), markdown);
}

export function writeProposalAtomic(paths: WorkspacePaths, id: ProposalId, markdown: string): void {
  writeFileAtomic(join(paths.proposalsDir, proposalFileName(id)), markdown);
}

export function createProposalExclusive(paths: WorkspacePaths, id: ProposalId, markdown: string): Result<true> {
  mkdirSync(paths.proposalsDir, { recursive: true });
  const targetPath = join(paths.proposalsDir, proposalFileName(id));
  try {
    writeFileSync(targetPath, markdown, { encoding: "utf8", flag: "wx" });
    return ok(true);
  } catch (error) {
    if (errnoCode(error) === "EEXIST") {
      return err(
        new NormaError(ERROR_CODES.idConflict, {
          [ERROR_PARAM_KEYS.id]: id,
          [ERROR_PARAM_KEYS.reason]: CONFLICT_REASONS.fileExists,
        }),
      );
    }
    throw error;
  }
}

export function nextProposalId(paths: WorkspacePaths): ProposalId {
  const sequences = proposalSequenceNumbers(paths.proposalsDir);
  const highest = sequences.length === 0 ? 0 : Math.max(...sequences);
  const candidate = `P-${String(highest + 1).padStart(4, "0")}`;
  const parsed = parseProposalId(candidate);
  if (!parsed.ok) {
    throw parsed.error;
  }
  return parsed.value;
}

export function prepareDecisionLockPath(paths: WorkspacePaths): string {
  mkdirSync(paths.normaDir, { recursive: true });
  return join(paths.normaDir, DECISION_LOCK_FILE);
}

export function readLockFileState(lockPath: string): LockFileState | undefined {
  try {
    const stats = statSync(lockPath);
    const content = readFileSync(lockPath, "utf8");
    return { content, mtimeMs: stats.mtimeMs };
  } catch (error) {
    if (errnoCode(error) === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

export function createLockFileExclusive(lockPath: string, content: string): boolean {
  let descriptor: number;
  try {
    descriptor = openSync(lockPath, "wx");
  } catch (error) {
    if (errnoCode(error) === "EEXIST") {
      return false;
    }
    throw error;
  }
  let failure: unknown;
  try {
    writeFileSync(descriptor, content, "utf8");
  } catch (error) {
    failure = error;
  }
  try {
    closeSync(descriptor);
  } catch (error) {
    if (failure === undefined) {
      failure = error;
    }
  }
  if (failure !== undefined) {
    try {
      unlinkIfExists(lockPath);
    } catch (cleanupError) {
      const original = failure instanceof Error ? failure.message : String(failure);
      throw new Error(`Lock cleanup failed after write error: ${original}`, { cause: cleanupError });
    }
    throw failure;
  }
  return true;
}

export const currentTimeMs = (): number => Date.now();

export const createLockToken = (): string => randomBytes(12).toString("hex");

function decisionJournalPath(paths: WorkspacePaths): string {
  return join(paths.normaDir, DECISION_JOURNAL_FILE);
}

export const decisionJournalExists = (paths: WorkspacePaths): boolean => existsSync(decisionJournalPath(paths));

export function readDecisionJournalText(paths: WorkspacePaths): string | undefined {
  try {
    return readFileSync(decisionJournalPath(paths), "utf8");
  } catch (error) {
    if (errnoCode(error) === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

export function writeDecisionJournalAtomic(paths: WorkspacePaths, content: string): void {
  writeFileAtomic(decisionJournalPath(paths), content);
}

export function removeDecisionJournal(paths: WorkspacePaths): void {
  unlinkIfExists(decisionJournalPath(paths));
}
