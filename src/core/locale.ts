import { z } from "zod";

import { err, ok, NormaError } from "#core/result.ts";
import {
  CLI_OPTIONS,
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  ERROR_REASONS,
  SUPPORTED_LOCALES,
  USAGE_REASONS,
} from "#core/types.ts";
import type { Locale } from "#core/types.ts";

export { SUPPORTED_LOCALES };
export type { Locale };

export const DEFAULT_LOCALE: Locale = "es";

const localeSchema = z.enum(SUPPORTED_LOCALES);

export const LOCALE_WARNING_CODES = {
  invalidEnvLocale: "invalid_env_locale",
} as const;

export type LocaleWarningCode = (typeof LOCALE_WARNING_CODES)[keyof typeof LOCALE_WARNING_CODES];

export interface LocaleWarning {
  readonly code: LocaleWarningCode;
  readonly value: string;
}

export interface LocaleInput {
  readonly flag?: string | undefined;
  readonly env?: string | undefined;
  readonly config?: unknown;
}

export type LocaleSource = "flag" | "env" | "config" | "default";

export interface ResolvedLocale {
  readonly locale: Locale;
  readonly source: LocaleSource;
  readonly warning?: LocaleWarning;
}

export type LocaleResolution =
  | { readonly ok: true; readonly value: ResolvedLocale }
  | { readonly ok: false; readonly error: NormaError; readonly warning?: LocaleWarning };

interface LocaleResolutionInput {
  readonly locale: Locale;
  readonly source: LocaleSource;
  readonly warning?: LocaleWarning | undefined;
}

function okResolution({ locale, source, warning }: LocaleResolutionInput): LocaleResolution {
  if (warning === undefined) {
    return ok({ locale, source });
  }
  return ok({ locale, source, warning });
}

export function isLocale(value: unknown): value is Locale {
  return localeSchema.safeParse(value).success;
}

function resolveFlag(flag: string): LocaleResolution {
  if (isLocale(flag)) {
    return okResolution({ locale: flag, source: "flag" });
  }
  return err(
    new NormaError(ERROR_CODES.usage, {
      [ERROR_PARAM_KEYS.reason]: USAGE_REASONS.invalidLocale,
      [ERROR_PARAM_KEYS.option]: CLI_OPTIONS.lang,
      [ERROR_PARAM_KEYS.value]: flag,
      [ERROR_PARAM_KEYS.supported]: SUPPORTED_LOCALES.join(", "),
    }),
  );
}

function resolveConfig(config: unknown, warning: LocaleWarning | undefined): LocaleResolution {
  if (config === undefined) {
    return okResolution({ locale: DEFAULT_LOCALE, source: "default", warning });
  }
  if (isLocale(config)) {
    return okResolution({ locale: config, source: "config", warning });
  }
  const error = new NormaError(ERROR_CODES.invalidConfig, {
    [ERROR_PARAM_KEYS.reason]: ERROR_REASONS.invalidLocale,
    [ERROR_PARAM_KEYS.value]: describeValue(config),
  });
  if (warning === undefined) {
    return { ok: false, error };
  }
  return { ok: false, error, warning };
}

export function resolveLocale(input: LocaleInput): LocaleResolution {
  const { flag, env, config } = input;
  if (flag !== undefined) {
    return resolveFlag(flag);
  }

  let warning: LocaleWarning | undefined;
  if (env !== undefined) {
    if (isLocale(env)) {
      return okResolution({ locale: env, source: "env" });
    }
    warning = { code: LOCALE_WARNING_CODES.invalidEnvLocale, value: env };
  }

  return resolveConfig(config, warning);
}

function describeValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return String(value);
  }
  if (typeof value === "object") {
    return JSON.stringify(value) ?? "?";
  }
  return typeof value;
}
