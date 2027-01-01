import { parseCommandLine, type ParsedCommandLine } from "#cli/args.ts";
import { runCheckCommand } from "#cli/commands/check.ts";
import { runApprove, runReject } from "#cli/commands/decide.ts";
import { renderCommandHelp, renderGeneralHelp, renderVersion, runHelp } from "#cli/commands/help.ts";
import { runInit } from "#cli/commands/init.ts";
import { runMcpCommand } from "#cli/commands/mcp.ts";
import { runPropose } from "#cli/commands/propose.ts";
import { runContext, runList, runSearch, runShow } from "#cli/commands/query.ts";
import { runReview } from "#cli/commands/review.ts";
import { isWorkspaceCommand } from "#cli/options.ts";
import {
  createOutput,
  resolveEnvironmentLocale,
  writeCliError,
  writeLocaleWarning,
  type CliEnvironment,
  type CliSession,
} from "#cli/session.ts";
import { resolveWorkspaceUsage, type WorkspaceUsage } from "#cli/usage-validation.ts";
import { loadConfig, resolveWorkspace } from "#core/config.ts";
import { NormaError, ok, type Result } from "#core/result.ts";
import { assertNever, APP_VERSION, ENV_VARS, type CliCommandName, type WorkspacePaths } from "#core/types.ts";
import { resolveLocale, type Locale, type LocaleResolution, type LocaleWarning } from "#i18n/index.ts";

type SuccessfulLocaleResolution = Extract<LocaleResolution, { ok: true }>;

interface LocaleFailureInput {
  readonly input: CliEnvironment;
  readonly envLocale: string | undefined;
  readonly resolution: Extract<LocaleResolution, { ok: false }>;
}

function reportLocaleFailure({ input, envLocale, resolution }: LocaleFailureInput): number {
  const fallback = resolveEnvironmentLocale(envLocale);
  const output = createOutput(input, fallback.locale);
  writeLocaleWarning(output, fallback.warning);
  writeLocaleWarning(output, resolution.warning);
  return writeCliError(output, resolution.error);
}

interface PreliminaryErrorInput {
  readonly input: CliEnvironment;
  readonly locale: Locale;
  readonly warning: LocaleWarning | undefined;
  readonly error: NormaError;
}

function emitPreliminaryError({ input, locale, warning, error }: PreliminaryErrorInput): number {
  const output = createOutput(input, locale);
  writeLocaleWarning(output, warning);
  return writeCliError(output, error);
}

function dispatchWorkspaceCommand(session: CliSession, usage: WorkspaceUsage): number | Promise<number> {
  switch (usage.command) {
    case "check":
      return runCheckCommand(session);
    case "search":
      return runSearch(session, usage);
    case "context":
      return runContext(session, usage);
    case "show":
      return runShow(session, usage);
    case "list":
      return runList(session, usage);
    case "propose":
      return runPropose(session, usage);
    case "review":
      return runReview(session, usage);
    case "approve":
      return runApprove(session, usage);
    case "reject":
      return runReject(session, usage);
    default:
      return assertNever(usage);
  }
}

interface WorkspaceCommandInput {
  readonly input: CliEnvironment;
  readonly parsed: ParsedCommandLine;
  readonly usage: WorkspaceUsage;
  readonly preliminary: SuccessfulLocaleResolution;
}

type WorkspaceSessionResult =
  | { readonly ok: true; readonly session: CliSession }
  | { readonly ok: false; readonly exitCode: number };

interface PreliminaryErrorExitInput {
  readonly input: CliEnvironment;
  readonly preliminary: SuccessfulLocaleResolution;
  readonly error: NormaError;
}

function preliminaryErrorExit({ input, preliminary, error }: PreliminaryErrorExitInput): number {
  return emitPreliminaryError({
    input,
    locale: preliminary.value.locale,
    warning: preliminary.value.warning,
    error,
  });
}

function createWorkspaceSession({ input, parsed, usage, preliminary }: WorkspaceCommandInput): WorkspaceSessionResult {
  const pathsResult = resolveWorkspace({
    root: parsed.root,
    env: input.env[ENV_VARS.root],
    cwd: input.cwd,
  });
  if (!pathsResult.ok) {
    return { ok: false, exitCode: preliminaryErrorExit({ input, preliminary, error: pathsResult.error }) };
  }
  const paths: WorkspacePaths = pathsResult.value;
  const loaded = loadConfig(paths);
  if (!loaded.ok && usage.command !== "check") {
    return { ok: false, exitCode: preliminaryErrorExit({ input, preliminary, error: loaded.error }) };
  }
  const resolution = loaded.ok
    ? resolveLocale({ flag: parsed.lang, env: input.env[ENV_VARS.lang], config: loaded.value.locale })
    : undefined;
  if (resolution !== undefined && !resolution.ok) {
    return { ok: false, exitCode: preliminaryErrorExit({ input, preliminary, error: resolution.error }) };
  }
  const locale = resolution?.ok === true ? resolution.value.locale : preliminary.value.locale;
  const warning = resolution?.ok === true ? resolution.value.warning : preliminary.value.warning;
  const output = createOutput(input, locale);
  writeLocaleWarning(output, warning);
  return { ok: true, session: { ...output, parsed, paths } };
}

function runWorkspaceCommand(args: WorkspaceCommandInput): number | Promise<number> {
  const sessionResult = createWorkspaceSession(args);
  if (!sessionResult.ok) {
    return sessionResult.exitCode;
  }
  return dispatchWorkspaceCommand(sessionResult.session, args.usage);
}

interface NonWorkspaceCommandInput {
  readonly input: CliEnvironment;
  readonly parsed: ParsedCommandLine;
  readonly preliminary: SuccessfulLocaleResolution;
}

function runNonWorkspaceCommand({ input, parsed, preliminary }: NonWorkspaceCommandInput): number | Promise<number> {
  const output = createOutput(input, preliminary.value.locale);
  const startsMcpServer = parsed.command === "mcp" && !parsed.help && !parsed.version;
  if (!startsMcpServer) {
    writeLocaleWarning(output, preliminary.value.warning);
  }
  if (parsed.help) {
    return parsed.command === undefined
      ? renderGeneralHelp(output, APP_VERSION)
      : renderCommandHelp(output, parsed.command);
  }
  if (parsed.version) {
    return renderVersion(output, APP_VERSION);
  }
  if (parsed.command === "help") {
    return runHelp(output, parsed.positionals);
  }
  if (parsed.command === "mcp") {
    return runMcpCommand(output, parsed, preliminary.value.warning);
  }
  throw new Error("Unhandled non-workspace command");
}

interface CliInvocation {
  readonly parsed: ParsedCommandLine;
  readonly preliminary: SuccessfulLocaleResolution;
  readonly workspaceUsage: WorkspaceUsage | null;
}

type CliPreparation =
  | { readonly ok: true; readonly invocation: CliInvocation }
  | { readonly ok: false; readonly exitCode: number };

function resolveOptionalWorkspaceUsage(
  parsed: ParsedCommandLine,
  command: CliCommandName | undefined,
): Result<WorkspaceUsage | null> {
  if (parsed.help || parsed.version || command === undefined || !isWorkspaceCommand(command)) {
    return ok(null);
  }
  const usageResult = resolveWorkspaceUsage(parsed, command);
  if (!usageResult.ok) {
    return usageResult;
  }
  return ok(usageResult.value);
}

function prepareInvocation(input: CliEnvironment): CliPreparation {
  const parsed = parseCommandLine(input.argv);
  const envLocale = input.env[ENV_VARS.lang];
  const preliminary = resolveLocale({ flag: parsed.lang, env: envLocale });
  if (!preliminary.ok) {
    return { ok: false, exitCode: reportLocaleFailure({ input, envLocale, resolution: preliminary }) };
  }
  const locale = preliminary.value.locale;
  const warning = preliminary.value.warning;
  if (parsed.error !== undefined) {
    return { ok: false, exitCode: emitPreliminaryError({ input, locale, warning, error: parsed.error }) };
  }
  const usageResult = resolveOptionalWorkspaceUsage(parsed, parsed.command);
  if (!usageResult.ok) {
    return { ok: false, exitCode: emitPreliminaryError({ input, locale, warning, error: usageResult.error }) };
  }
  return { ok: true, invocation: { parsed, preliminary, workspaceUsage: usageResult.value } };
}

export async function runCli(input: CliEnvironment): Promise<number> {
  const preparation = prepareInvocation(input);
  if (!preparation.ok) {
    return preparation.exitCode;
  }
  const { parsed, preliminary, workspaceUsage } = preparation.invocation;
  if (parsed.help || parsed.version || parsed.command === "help" || parsed.command === "mcp") {
    return runNonWorkspaceCommand({ input, parsed, preliminary });
  }
  if (parsed.command === "init") {
    return runInit(input, parsed);
  }
  if (parsed.command === undefined || !isWorkspaceCommand(parsed.command) || workspaceUsage === null) {
    throw new Error("Prepared invocation is missing its workspace command");
  }
  const exitCode = await runWorkspaceCommand({ input, parsed, usage: workspaceUsage, preliminary });
  return exitCode;
}
