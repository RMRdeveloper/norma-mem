import { hasFlag, type ParsedCommandLine } from "#cli/args.ts";
import { OPTION } from "#cli/options.ts";
import {
  createOutput,
  resolveEnvironmentLocale,
  writeCliError,
  writeLine,
  writeLocaleWarning,
  type CliEnvironment,
  type CliOutput,
} from "#cli/session.ts";
import { resolveStartDirectory } from "#core/config.ts";
import { initProject } from "#core/init.ts";
import { ENV_VARS, EXIT_CODES, type Locale } from "#core/types.ts";
import { getMessages, isLocale, resolveLocale } from "#i18n/index.ts";

function initRoot(input: CliEnvironment, parsed: ParsedCommandLine): string {
  return resolveStartDirectory({
    root: parsed.root,
    env: input.env[ENV_VARS.root],
    cwd: input.cwd,
  });
}

function fallbackOutput(input: CliEnvironment, flagLocale: Locale | undefined): CliOutput {
  const envLocale = input.env[ENV_VARS.lang];
  const resolution = resolveLocale({
    ...(flagLocale === undefined ? {} : { flag: flagLocale }),
    env: envLocale,
  });
  if (resolution.ok) {
    const output = createOutput(input, resolution.value.locale);
    writeLocaleWarning(output, resolution.value.warning);
    return output;
  }
  const fallback = resolveEnvironmentLocale(envLocale);
  const output = createOutput(input, fallback.locale);
  writeLocaleWarning(output, fallback.warning);
  return output;
}

export function runInit(input: CliEnvironment, parsed: ParsedCommandLine): number {
  const flagLocale = isLocale(parsed.lang) ? parsed.lang : undefined;
  const outcome = initProject({
    root: initRoot(input, parsed),
    includeAgents: !hasFlag(parsed, OPTION.noAgents),
    ...(flagLocale === undefined ? {} : { locale: flagLocale }),
    envLocale: input.env[ENV_VARS.lang],
    templatesFor: (locale) => getMessages(locale).templates,
    updateLocaleOnExisting: false,
  });
  if (!outcome.ok) {
    return writeCliError(fallbackOutput(input, flagLocale), outcome.error);
  }
  const output = createOutput(input, outcome.value.activeLocale);
  writeLocaleWarning(output, outcome.value.warning);
  const rendered = output.messages.cli.init.rendered({
    root: outcome.value.root,
    created: outcome.value.created,
    existing: outcome.value.existing,
    agentsUpdated: outcome.value.agentsUpdated,
    alreadyInitialized: outcome.value.alreadyInitialized,
  });
  writeLine(output.input.writeStdout, rendered);
  return EXIT_CODES.success;
}
