import { hasFlag, type ParsedCommandLine } from "#cli/args.ts";
import { OPTION } from "#cli/options.ts";
import { writeCliError, writeLocaleWarning, type CliOutput } from "#cli/session.ts";
import { conflictingOptionsError } from "#cli/usage.ts";
import type { McpProfileName } from "#core/mcp-contract.ts";
import type { LocaleWarning } from "#i18n/types.ts";

function resolveProfile(parsed: ParsedCommandLine): McpProfileName {
  if (hasFlag(parsed, OPTION.readOnly)) {
    return "read-only";
  }
  if (hasFlag(parsed, OPTION.noApprove)) {
    return "no-approve";
  }
  return "full";
}

export function runMcpCommand(
  output: CliOutput,
  parsed: ParsedCommandLine,
  warning: LocaleWarning | undefined,
): number | Promise<number> {
  if (hasFlag(parsed, OPTION.noApprove) && hasFlag(parsed, OPTION.readOnly)) {
    writeLocaleWarning(output, warning);
    return writeCliError(output, conflictingOptionsError(OPTION.noApprove, OPTION.readOnly));
  }
  return output.input.launchMcp({
    root: parsed.root,
    lang: parsed.lang,
    profile: resolveProfile(parsed),
    env: output.input.env,
    cwd: output.input.cwd,
  });
}
