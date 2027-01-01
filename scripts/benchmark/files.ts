import { createHash, randomBytes } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";

export interface TreeFileEntry {
  readonly path: string;
  readonly sha256: string;
  readonly size: number;
}

export interface TreeHash {
  readonly sha256: string;
  readonly files: readonly TreeFileEntry[];
  readonly directories: readonly string[];
  readonly entryCount: number;
}

export function sha256Buffer(content: Buffer | string): string {
  return createHash("sha256").update(content).digest("hex");
}

export function sha256Text(text: string): string {
  return sha256Buffer(Buffer.from(text, "utf8"));
}

export function sha256File(path: string): string {
  return sha256Buffer(readFileSync(path));
}

export function toPosix(path: string): string {
  return path.replaceAll("\\", "/");
}

export function comparePaths(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function hashTree(root: string): TreeHash {
  const files: TreeFileEntry[] = [];
  const directories: string[] = [];
  const lines: string[] = [];
  const visit = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true }).toSorted((left, right) =>
      comparePaths(left.name, right.name),
    );
    for (const entry of entries) {
      const full = join(dir, entry.name);
      const rel = toPosix(relative(root, full));
      if (entry.isDirectory()) {
        directories.push(rel);
        lines.push(`d ${rel}\n`);
        visit(full);
      } else if (entry.isFile()) {
        const content = readFileSync(full);
        const digest = sha256Buffer(content);
        files.push({ path: rel, sha256: digest, size: content.byteLength });
        lines.push(`f ${rel}\u0000${content.byteLength}\u0000${digest}\n`);
      } else if (entry.isSymbolicLink()) {
        lines.push(`l ${rel}\n`);
      }
    }
  };
  visit(root);
  return { sha256: sha256Buffer(lines.join("")), files, directories, entryCount: files.length + directories.length };
}

export function ensureDir(path: string): void {
  mkdirSync(path, { recursive: true });
}

export function writeTextFile(path: string, content: string): void {
  ensureDir(dirname(path));
  writeFileSync(path, content, "utf8");
}

export function writeJsonFile(path: string, value: unknown): void {
  writeTextFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function randomSuffix(bytes = 4): string {
  return randomBytes(bytes).toString("hex");
}

export function copyDirectory(source: string, destination: string): void {
  cpSync(source, destination, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: false });
}

export function copyFile(source: string, destination: string): void {
  ensureDir(dirname(destination));
  cpSync(source, destination, { force: false, errorOnExist: true });
}

export function removePath(path: string): void {
  if (existsSync(path)) {
    rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

export function movePath(source: string, destination: string): void {
  renameSync(source, destination);
}

export function fileSize(path: string): number {
  return statSync(path).size;
}

export function listDirectoryNames(path: string): readonly string[] {
  if (!existsSync(path)) {
    return [];
  }
  return readdirSync(path).toSorted();
}

export function readJsonStrict<T>(path: string): T {
  const text = readFileSync(path, "utf8");
  try {
    return JSON.parse(text) as T;
  } catch (error) {
    throw new TypeError(`Invalid JSON in ${path}`, { cause: error });
  }
}
