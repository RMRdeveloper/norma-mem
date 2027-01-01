import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { sha256Buffer, toPosix } from "./files.ts";
import { parseEventsJsonl } from "./metrics.ts";
import { mergeSanitizationReports, sanitizeText } from "./sanitize.ts";
import type { SanitizationReport } from "./types.ts";
import { isRecord } from "./validation-types.ts";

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

export interface ArchivedTranscripts {
  readonly report: SanitizationReport & { readonly files: Readonly<Record<string, string>> };
  readonly fileCount: number;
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

export function archiveSanitizedTranscripts(input: {
  readonly sourceRoot: string;
  readonly destRoot: string;
}): ArchivedTranscripts {
  const sourceRoot = resolve(input.sourceRoot);
  const destRoot = resolve(input.destRoot);
  const sourceFiles = listTextFiles(sourceRoot);
  const prepared = sourceFiles.map((source) => {
    const relativePath = toPosix(relative(sourceRoot, source));
    const content = readFileSync(source, "utf8");
    const sanitized = sanitizeText(content);
    return { relativePath, text: sanitized.text, report: sanitized.report };
  });
  if (existsSync(destRoot) && destRoot !== sourceRoot) {
    for (const file of listTextFiles(destRoot)) {
      const rel = toPosix(relative(destRoot, file));
      if (!prepared.some((item) => item.relativePath === rel)) {
        writeFileSync(file, "");
      }
    }
  }
  const hashes: Record<string, string> = {};
  for (const item of prepared) {
    const dest = join(destRoot, item.relativePath);
    mkdirSync(dirname(dest), { recursive: true });
    if (!existsSync(dest) || readFileSync(dest, "utf8") !== item.text) {
      writeFileSync(dest, item.text, "utf8");
    }
    hashes[item.relativePath] = sha256Buffer(item.text);
  }
  const merged = mergeSanitizationReports(prepared.map((item) => item.report));
  return {
    report: { ...merged, applied: true, files: hashes },
    fileCount: prepared.length,
  };
}

export function transcriptDirectoryMatches(input: {
  readonly root: string;
  readonly taskId: string;
  readonly rep: number;
}): boolean {
  const target = join(input.root, input.taskId, `rep-${String(input.rep)}`);
  return existsSync(target) && statSync(target).isDirectory();
}

export function transcriptRegistryEntry(taskId: string, rep: number, turn: number): string {
  return `transcripts/${taskId}/rep-${String(rep)}/turn-${String(turn)}.events.jsonl`;
}

export function isTranscriptRecord(value: unknown): boolean {
  return isRecord(value) && typeof value["task_id"] === "string";
}

export function sha256TranscriptFile(path: string): string {
  return sha256Buffer(readFileSync(path));
}
