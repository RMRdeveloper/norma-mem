import { existsSync, readFileSync } from "node:fs";

import { parse as parseYaml } from "yaml";

import { environmentError } from "./errors.ts";

export function parseFrontmatterObject(path: string): Record<string, unknown> | null {
  if (!existsSync(path)) {
    return null;
  }
  const text = readFileSync(path, "utf8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/u.exec(text);
  if (match === null) {
    throw environmentError("integrity_frontmatter_missing", `File lacks valid frontmatter: ${path}`);
  }
  let parsed: unknown;
  try {
    parsed = parseYaml(match[1] ?? "") as unknown;
  } catch (error) {
    throw environmentError("integrity_frontmatter_invalid", `Invalid YAML frontmatter: ${path}`, null, error);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw environmentError("integrity_frontmatter_invalid", `Frontmatter is not an object: ${path}`);
  }
  return parsed as Record<string, unknown>;
}

export function redactValue(value: unknown, key?: string): unknown {
  if (key !== undefined && (key === "review_token" || key.toLowerCase().includes("token"))) {
    return "<redacted-64-hex>";
  }
  if (typeof value === "string") {
    return value.length > 300 ? `${value.slice(0, 300)}…` : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item));
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(record).map(([entryKey, entryValue]) => [entryKey, redactValue(entryValue, entryKey)]),
    );
  }
  return value;
}
