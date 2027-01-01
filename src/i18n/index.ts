import type { CheckIssue } from "#core/check-report.ts";
import {
  DEFAULT_LOCALE,
  LOCALE_WARNING_CODES,
  SUPPORTED_LOCALES,
  isLocale,
  resolveLocale,
  type Locale,
  type LocaleInput,
  type LocaleResolution,
  type LocaleSource,
  type LocaleWarning,
  type LocaleWarningCode,
  type ResolvedLocale,
} from "#core/locale.ts";
import type { NormaError } from "#core/result.ts";
import { assertNever } from "#core/types.ts";
import { enUS } from "#i18n/en-US.ts";
import { es } from "#i18n/es.ts";
import { ERROR_MESSAGE_KEY_BY_CODE, ISSUE_MESSAGE_KEY_BY_CODE, type Messages } from "#i18n/types.ts";

export {
  DEFAULT_LOCALE,
  LOCALE_WARNING_CODES,
  SUPPORTED_LOCALES,
  isLocale,
  resolveLocale,
  type Locale,
  type LocaleInput,
  type LocaleResolution,
  type LocaleSource,
  type LocaleWarning,
  type LocaleWarningCode,
  type ResolvedLocale,
};

export function getMessages(locale: Locale): Messages {
  switch (locale) {
    case "es":
      return es;
    case "en-US":
      return enUS;
    default:
      return assertNever(locale);
  }
}

export function formatError(locale: Locale, error: NormaError): string {
  const messageKey = ERROR_MESSAGE_KEY_BY_CODE[error.code];
  const render = getMessages(locale).errors[messageKey];
  return `Error [${error.code}]: ${render(error.params)}`;
}

export function formatIssueMessage(locale: Locale, issue: CheckIssue): string {
  const messages = getMessages(locale);
  const messageKey = ISSUE_MESSAGE_KEY_BY_CODE[issue.code];
  return messages.issues[messageKey](issue.params);
}

export function formatIssue(locale: Locale, issue: CheckIssue): string {
  const messages = getMessages(locale);
  const level = messages.issueLevels[issue.severity];
  const message = formatIssueMessage(locale, issue);
  if (issue.file === undefined) {
    return `${level} [${issue.code}]: ${message}`;
  }
  return `${level} [${issue.code}] ${issue.file}: ${message}`;
}
