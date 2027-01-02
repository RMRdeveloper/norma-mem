import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";

import { sha256Buffer, toPosix } from "./files.ts";
import { parseEventsJsonl } from "./metrics.ts";
import {
  environmentSnapshotFromTexts,
  mergeEnvironmentSnapshots,
  mergeSanitizationReports,
  sanitizeText,
} from "./sanitize.ts";
import type { SanitizationReport } from "./types.ts";

export const TRANSCRIPT_GZIP_THRESHOLD_BYTES = 50 * 1024 * 1024;

export interface TranscriptTaskSpec {
  readonly taskId: string;
  readonly turns: number;
}

export interface TranscriptValidationResult {
  readonly errors: readonly string[];
  readonly root: string | null;
}

export function locateTranscriptsRoot(inputPath: string): string | null {
  const absolute = resolve(inputPath);
  if (!existsSync(absolute)) {
    return null;
  }
  if (absolute.endsWith("transcripts") || existsSync(join(absolute, "transcripts"))) {
    return absolute.endsWith("transcripts") ? absolute : join(absolute, "transcripts");
  }
  return absolute;
}

function validateEventFile(path: string, root: string, errors: string[]): void {
  try {
    const events = parseEventsJsonl(readFileSync(path, "utf8"));
    if (events.length === 0) {
      errors.push(`empty events.jsonl in ${toPosix(relative(root, path))}`);
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : `invalid events.jsonl in ${path}`);
  }
}

function validateTaskTrace(input: {
  readonly root: string;
  readonly task: TranscriptTaskSpec;
  readonly rep: number;
}): readonly string[] {
  const errors: string[] = [];
  const dir = join(input.root, input.task.taskId, `rep-${String(input.rep)}`);
  if (!existsSync(dir)) {
    return [`missing transcript directory ${input.task.taskId}/rep-${String(input.rep)}`];
  }
  for (let turn = 1; turn <= input.task.turns; turn += 1) {
    for (const suffix of ["events.jsonl", "stderr", "final.txt"]) {
      const path = join(dir, `turn-${String(turn)}.${suffix}`);
      if (!existsSync(path)) {
        errors.push(`missing transcript file ${toPosix(relative(input.root, path))}`);
        continue;
      }
      if (suffix === "events.jsonl") {
        validateEventFile(path, input.root, errors);
      }
    }
  }
  return errors;
}

export function validateTranscripts(input: {
  readonly transcriptsPath: string;
  readonly tasks: readonly TranscriptTaskSpec[];
  readonly repetitions: number;
}): TranscriptValidationResult {
  const root = locateTranscriptsRoot(input.transcriptsPath);
  if (root === null) {
    return { errors: [`transcripts directory not found: ${input.transcriptsPath}`], root: null };
  }
  const errors: string[] = [];
  for (const task of input.tasks) {
    for (let rep = 1; rep <= input.repetitions; rep += 1) {
      errors.push(...validateTaskTrace({ root, task, rep }));
    }
  }
  return { errors, root };
}

export interface CompressedTranscriptRecord {
  readonly original_path: string;
  readonly archived_path: string;
  readonly original_sha256: string;
  readonly original_size_bytes: number;
  readonly sha256: string;
  readonly size_bytes: number;
}

export interface ArchivedSanitizationReport extends SanitizationReport {
  readonly files: Readonly<Record<string, string>>;
  readonly compressed?: readonly CompressedTranscriptRecord[];
}

export interface ArchivedTranscripts {
  readonly report: ArchivedSanitizationReport;
  readonly fileCount: number;
  readonly archivedPaths: Readonly<Record<string, string>>;
}

interface PreparedTranscript {
  readonly relativePath: string;
  readonly archivedRelativePath: string;
  readonly bytes: Buffer;
  readonly sha256: string;
  readonly report: SanitizationReport;
  readonly compressed?: CompressedTranscriptRecord;
}

function listTextFiles(root: string): readonly string[] {
  const files: string[] = [];
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).toSorted((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
    )) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  };
  visit(root);
  return files;
}

function* readSourceTexts(files: readonly string[]): Generator<string> {
  for (const file of files) {
    yield readFileSync(file, "utf8");
  }
}

function prepareTranscript(input: {
  readonly source: string;
  readonly sourceRoot: string;
  readonly maxUncompressedBytes: number;
  readonly environment: Readonly<Record<string, string>>;
}): PreparedTranscript {
  const relativePath = toPosix(relative(input.sourceRoot, input.source));
  const rawBytes = readFileSync(input.source);
  const content = rawBytes.toString("utf8");
  const sanitized = sanitizeText(content, { environment: input.environment });
  const textBytes = Buffer.from(sanitized.text, "utf8");
  if (rawBytes.byteLength > input.maxUncompressedBytes) {
    const compressedBytes = gzipSync(textBytes);
    const archivedRelativePath = `${relativePath}.gz`;
    const digest = sha256Buffer(compressedBytes);
    return {
      relativePath,
      archivedRelativePath,
      bytes: compressedBytes,
      sha256: digest,
      report: sanitized.report,
      compressed: {
        original_path: relativePath,
        archived_path: archivedRelativePath,
        original_sha256: sha256Buffer(rawBytes),
        original_size_bytes: rawBytes.byteLength,
        sha256: digest,
        size_bytes: compressedBytes.byteLength,
      },
    };
  }
  const digest = sha256Buffer(textBytes);
  return {
    relativePath,
    archivedRelativePath: relativePath,
    bytes: textBytes,
    sha256: digest,
    report: sanitized.report,
  };
}

function buildArchivedPaths(prepared: readonly PreparedTranscript[]): Readonly<Record<string, string>> {
  const archivedPaths: Record<string, string> = {};
  for (const item of prepared) {
    archivedPaths[item.relativePath] = item.archivedRelativePath;
  }
  return archivedPaths;
}

function removeObsoleteArchiveFiles(prepared: readonly PreparedTranscript[], destRoot: string): void {
  if (!existsSync(destRoot)) {
    return;
  }
  for (const file of listTextFiles(destRoot)) {
    const rel = toPosix(relative(destRoot, file));
    if (!prepared.some((item) => item.archivedRelativePath === rel)) {
      unlinkSync(file);
    }
  }
}

function writePreparedArchive(input: {
  readonly prepared: readonly PreparedTranscript[];
  readonly destRoot: string;
}): Readonly<Record<string, string>> {
  const hashes: Record<string, string> = {};
  for (const item of input.prepared) {
    const dest = join(input.destRoot, item.archivedRelativePath);
    mkdirSync(dirname(dest), { recursive: true });
    if (!existsSync(dest) || !readFileSync(dest).equals(item.bytes)) {
      writeFileSync(dest, item.bytes);
    }
    hashes[item.archivedRelativePath] = item.sha256;
  }
  removeObsoleteArchiveFiles(input.prepared, input.destRoot);
  return hashes;
}

export function archiveSanitizedTranscripts(input: {
  readonly sourceRoot: string;
  readonly destRoot: string;
  readonly maxUncompressedBytes?: number;
  readonly environment?: Readonly<Record<string, string>>;
}): ArchivedTranscripts {
  const sourceRoot = resolve(input.sourceRoot);
  const destRoot = resolve(input.destRoot);
  const maxUncompressedBytes = input.maxUncompressedBytes ?? TRANSCRIPT_GZIP_THRESHOLD_BYTES;
  const sourceFiles = listTextFiles(sourceRoot);
  const derivedEnvironment = environmentSnapshotFromTexts(readSourceTexts(sourceFiles));
  const environment = mergeEnvironmentSnapshots(derivedEnvironment, input.environment);
  const prepared = sourceFiles.map((source) =>
    prepareTranscript({ source, sourceRoot, maxUncompressedBytes, environment }),
  );
  const hashes = writePreparedArchive({ prepared, destRoot });
  const merged = mergeSanitizationReports(prepared.map((item) => item.report));
  const compressed = prepared.flatMap((item) => (item.compressed === undefined ? [] : [item.compressed]));
  return {
    report: {
      ...merged,
      applied: true,
      files: hashes,
      ...(compressed.length === 0 ? {} : { compressed }),
    },
    fileCount: prepared.length,
    archivedPaths: buildArchivedPaths(prepared),
  };
}
