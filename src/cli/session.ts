import type { ParsedCommandLine } from "#cli/args.ts";
import { exitCodeForError } from "#cli/usage.ts";
import type { McpProfileName } from "#core/mcp-contract.ts";
import type { NormaError } from "#core/result.ts";
import type { WorkspacePaths } from "#core/types.ts";
import { DEFAULT_LOCALE, formatError, getMessages, resolveLocale, type Locale } from "#i18n/index.ts";
import type { LocaleWarning, Messages } from "#i18n/types.ts";

export interface McpLaunchRequest {
  readonly root: string | undefined;
  readonly lang: string | undefined;
  readonly profile: McpProfileName;
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
}

export type McpLauncher = (request: McpLaunchRequest) => Promise<number>;

export interface CliEnvironment {
  readonly argv: readonly string[];
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
  readonly isStdinTty: boolean;
  readonly readStdin: () => Promise<string>;
  readonly writeStdout: (text: string) => void;
  readonly writeStderr: (text: string) => void;
  readonly launchMcp: McpLauncher;
}

export interface CliOutput {
  readonly input: CliEnvironment;
  readonly locale: Locale;
  readonly messages: Messages;
}

export interface CliSession extends CliOutput {
  readonly parsed: ParsedCommandLine;
  readonly paths: WorkspacePaths;
}

export function createOutput(input: CliEnvironment, locale: Locale): CliOutput {
  return { input, locale, messages: getMessages(locale) };
}

export interface EnvironmentLocaleResolution {
  readonly locale: Locale;
  readonly warning: LocaleWarning | undefined;
}

export function resolveEnvironmentLocale(envLocale: string | undefined): EnvironmentLocaleResolution {
  const fallback = resolveLocale({ env: envLocale });
  if (fallback.ok) {
    return { locale: fallback.value.locale, warning: fallback.value.warning };
  }
  return { locale: DEFAULT_LOCALE, warning: undefined };
}

export function writeLine(write: (text: string) => void, text: string): void {
  write(`${text}\n`);
}

export function writeJson(session: CliOutput, value: unknown): void {
  session.input.writeStdout(`${JSON.stringify(value, null, 2)}\n`);
}

export function writeCliError(session: CliOutput, error: NormaError): number {
  session.input.writeStderr(`${formatError(session.locale, error)}\n`);
  return exitCodeForError(error);
}

export function writeLocaleWarning(session: CliOutput, warning: LocaleWarning | undefined): void {
  if (warning === undefined) {
    return;
  }
  const message = session.messages.cli.warnings.invalidEnvLocale(warning.value, session.locale);
  session.input.writeStderr(`${message}\n`);
}
