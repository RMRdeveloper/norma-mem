import { isCliCommand } from "#cli/options.ts";
import { writeCliError, writeLine, type CliOutput } from "#cli/session.ts";
import { usageError } from "#cli/usage.ts";
import { APP_VERSION, ERROR_PARAM_KEYS, EXIT_CODES, USAGE_REASONS, type CliCommandName } from "#core/types.ts";

export function renderGeneralHelp(output: CliOutput, version: string): number {
  writeLine(output.input.writeStdout, output.messages.cli.help(version));
  return EXIT_CODES.success;
}

export function renderCommandHelp(output: CliOutput, command: CliCommandName): number {
  writeLine(output.input.writeStdout, output.messages.cli.commandHelp(command));
  return EXIT_CODES.success;
}

export function renderVersion(output: CliOutput, version: string): number {
  writeLine(output.input.writeStdout, output.messages.cli.versionLine(version));
  return EXIT_CODES.success;
}

export function runHelp(output: CliOutput, positionals: readonly string[]): number {
  const target = positionals[0];
  if (target === undefined) {
    return renderGeneralHelp(output, APP_VERSION);
  }
  if (!isCliCommand(target)) {
    return writeCliError(output, usageError(USAGE_REASONS.unknownCommand, { [ERROR_PARAM_KEYS.value]: target }));
  }
  return renderCommandHelp(output, target);
}
