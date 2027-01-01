import { readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SRC_DIR = fileURLToPath(new URL("../src", import.meta.url));

export type Layer = "main" | "cli" | "mcp" | "core-pure" | "core-app" | "core-infra" | "i18n";

export interface SourceUnit {
  readonly path: string;
  readonly relativePath: string;
  readonly source: string;
  readonly code: string;
  readonly layer: Layer;
  readonly imports: readonly string[];
}

export interface ImportViolation {
  readonly file: string;
  readonly specifier: string;
  readonly reason: string;
}

const INFRASTRUCTURE_FILES = new Set(["config.ts", "store.ts", "deps.ts"]);
const APPLICATION_FILES = new Set([
  "check.ts",
  "context.ts",
  "decision-journal.ts",
  "decision-lock.ts",
  "init.ts",
  "proposal-approve.ts",
  "proposal-create.ts",
  "proposal-reject.ts",
  "proposal-review.ts",
  "proposal-shared.ts",
  "proposals.ts",
  "queries.ts",
  "snapshot.ts",
]);

const ALLOWED_TARGETS: Readonly<Record<Layer, readonly Layer[]>> = {
  main: ["cli", "mcp"],
  cli: ["cli", "core-pure", "core-app", "core-infra", "i18n"],
  mcp: ["mcp", "core-pure", "core-app", "core-infra", "i18n"],
  "core-pure": ["core-pure"],
  "core-app": ["core-pure", "core-app", "core-infra"],
  "core-infra": ["core-pure", "core-infra"],
  i18n: ["i18n", "core-pure"],
};

const ALLOWED_BUILTINS: Readonly<Record<Layer, readonly string[]>> = {
  main: [],
  cli: ["node:path"],
  mcp: [],
  "core-pure": ["node:crypto"],
  "core-app": [],
  "core-infra": ["node:crypto", "node:fs", "node:path"],
  i18n: [],
};

const ALLOWED_PACKAGES: Readonly<Record<Layer, readonly string[]>> = {
  main: [],
  cli: [],
  mcp: [
    "@modelcontextprotocol/sdk/server/index.js",
    "@modelcontextprotocol/sdk/server/stdio.js",
    "@modelcontextprotocol/sdk/types.js",
    "zod",
  ],
  "core-pure": ["yaml", "zod"],
  "core-app": [],
  "core-infra": ["zod"],
  i18n: ["zod"],
};

const IMPORT_PATTERN = /\bfrom\s+"([^"]+)"|\bimport\s+"([^"]+)"|\bimport\s*\(\s*"([^"]+)"\s*\)/gu;

export function sourceFiles(directory: string): readonly string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFiles(path));
      continue;
    }
    if (entry.isFile() && entry.name.endsWith(".ts")) {
      files.push(path);
    }
  }
  return files.toSorted();
}

type QuoteState = "double" | "single" | "template";

function sanitizedChar(ch: string): string {
  return ch === "\n" ? "\n" : " ";
}

function stripLineComment(source: string, start: number, out: string[]): number {
  let index = start;
  while (index < source.length) {
    const ch = source[index] ?? "";
    out.push(sanitizedChar(ch));
    index += 1;
    if (ch === "\n") {
      return index;
    }
  }
  return index;
}

function stripBlockComment(source: string, start: number, out: string[]): number {
  let index = start;
  while (index < source.length) {
    const ch = source[index] ?? "";
    const next = source[index + 1] ?? "";
    if (ch === "*" && next === "/") {
      out.push("  ");
      return index + 2;
    }
    out.push(sanitizedChar(ch));
    index += 1;
  }
  return index;
}

function closingQuote(state: QuoteState): string {
  if (state === "double") {
    return '"';
  }
  return state === "single" ? "'" : "`";
}

function stripQuoted(source: string, start: number, state: QuoteState, out: string[]): number {
  const closing = closingQuote(state);
  let index = start;
  while (index < source.length) {
    const ch = source[index] ?? "";
    const next = source[index + 1] ?? "";
    if (ch === "\\") {
      out.push(" ", sanitizedChar(next));
      index += 2;
      continue;
    }
    out.push(sanitizedChar(ch));
    index += 1;
    if (ch === closing) {
      return index;
    }
  }
  return index;
}

export function stripLiteralsAndComments(source: string): string {
  const out: string[] = [];
  let index = 0;
  while (index < source.length) {
    const ch = source[index] ?? "";
    const next = source[index + 1] ?? "";
    if (ch === "/" && next === "/") {
      out.push("  ");
      index = stripLineComment(source, index + 2, out);
      continue;
    }
    if (ch === "/" && next === "*") {
      out.push("  ");
      index = stripBlockComment(source, index + 2, out);
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const state: QuoteState = ch === '"' ? "double" : ch === "'" ? "single" : "template";
      out.push(" ");
      index = stripQuoted(source, index + 1, state, out);
      continue;
    }
    out.push(ch);
    index += 1;
  }
  return out.join("");
}

function extractImports(source: string): readonly string[] {
  const specifiers: string[] = [];
  for (const match of source.matchAll(IMPORT_PATTERN)) {
    const specifier = match[1] ?? match[2] ?? match[3];
    if (specifier !== undefined) {
      specifiers.push(specifier);
    }
  }
  return specifiers;
}

function classify(relativePath: string): Layer {
  if (relativePath === "main.ts") {
    return "main";
  }
  if (relativePath === "mcp.ts" || relativePath.startsWith("mcp/")) {
    return "mcp";
  }
  if (relativePath.startsWith("cli/")) {
    return "cli";
  }
  if (relativePath.startsWith("i18n/")) {
    return "i18n";
  }
  if (relativePath.startsWith("core/")) {
    const name = basename(relativePath);
    if (INFRASTRUCTURE_FILES.has(name)) {
      return "core-infra";
    }
    if (APPLICATION_FILES.has(name)) {
      return "core-app";
    }
    return "core-pure";
  }
  throw new Error(`Unclassified source file: ${relativePath}`);
}

function toRelative(path: string): string {
  return relative(SRC_DIR, path).split(sep).join("/");
}

export function resolveInternalImport(fromPath: string, specifier: string): string | undefined {
  if (specifier === "#mcp") {
    return join(SRC_DIR, "mcp.ts");
  }
  if (specifier.startsWith("#cli/")) {
    return join(SRC_DIR, "cli", specifier.slice("#cli/".length));
  }
  if (specifier.startsWith("#core/")) {
    return join(SRC_DIR, "core", specifier.slice("#core/".length));
  }
  if (specifier.startsWith("#i18n/")) {
    return join(SRC_DIR, "i18n", specifier.slice("#i18n/".length));
  }
  if (specifier.startsWith("#mcp/")) {
    return join(SRC_DIR, "mcp", specifier.slice("#mcp/".length));
  }
  if (specifier.startsWith(".")) {
    return resolve(dirname(fromPath), specifier);
  }
  return undefined;
}

export function readSourceUnits(): readonly SourceUnit[] {
  return sourceFiles(SRC_DIR).map((path) => {
    const source = readFileSync(path, "utf8");
    const relativePath = toRelative(path);
    return {
      path,
      relativePath,
      source,
      code: stripLiteralsAndComments(source),
      layer: classify(relativePath),
      imports: extractImports(source),
    };
  });
}

export function importViolations(units: readonly SourceUnit[]): readonly ImportViolation[] {
  const violations: ImportViolation[] = [];
  for (const unit of units) {
    for (const specifier of unit.imports) {
      if (specifier.startsWith("node:")) {
        if (!ALLOWED_BUILTINS[unit.layer].includes(specifier)) {
          violations.push({ file: unit.relativePath, specifier, reason: `builtin not allowed for ${unit.layer}` });
        }
        continue;
      }
      if (specifier.startsWith(".") || specifier.startsWith("#")) {
        const target = resolveInternalImport(unit.path, specifier);
        if (target === undefined) {
          violations.push({ file: unit.relativePath, specifier, reason: "unknown internal alias" });
          continue;
        }
        const targetRelative = toRelative(target);
        const targetLayer = classify(targetRelative);
        if (!ALLOWED_TARGETS[unit.layer].includes(targetLayer)) {
          violations.push({
            file: unit.relativePath,
            specifier,
            reason: `${unit.layer} cannot import ${targetLayer} (${targetRelative})`,
          });
        }
        if (unit.layer === "main" && targetRelative !== "cli/process.ts" && targetRelative !== "mcp.ts") {
          violations.push({
            file: unit.relativePath,
            specifier,
            reason: "composition root may only wire cli/process.ts and mcp.ts",
          });
        }
        continue;
      }
      if (!ALLOWED_PACKAGES[unit.layer].includes(specifier)) {
        violations.push({ file: unit.relativePath, specifier, reason: `package not allowed for ${unit.layer}` });
      }
    }
  }
  return violations;
}
