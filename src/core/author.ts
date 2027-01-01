import { ENV_VARS } from "#core/types.ts";

export const DEFAULT_AUTHOR = "desconocido";

const AUTHOR_ENV_KEYS = [ENV_VARS.author, "USER", "USERNAME"] as const;

export function resolveAuthor(env: Readonly<Record<string, string | undefined>> = {}): string {
  for (const key of AUTHOR_ENV_KEYS) {
    const value = env[key];
    if (value !== undefined && value.trim() !== "") {
      return value;
    }
  }
  return DEFAULT_AUTHOR;
}
