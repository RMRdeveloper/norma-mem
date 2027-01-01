import type { CliCommandName } from "#core/types.ts";
import { enUSCliHelp } from "#i18n/en-US-cli-help.ts";
import { enUSCliOutput } from "#i18n/en-US-cli-render.ts";
import { enUSCliReview } from "#i18n/en-US-cli-review.ts";
import type { CliMessages } from "#i18n/types.ts";

function commandHelp(command: CliCommandName): string {
  return enUSCliHelp.commands[command];
}

export const enUSCli: CliMessages = {
  versionLine: (version) => `norma ${version}`,
  help: enUSCliHelp.general,
  commandHelp,
  warnings: {
    invalidEnvLocale: (value, activeLocale) =>
      `Warning: NORMA_LANG="${value}" is not supported; using locale "${activeLocale}".`,
  },
  bodyFileError: (path) => `Could not read the body file "${path}".`,
  ...enUSCliOutput,
  review: enUSCliReview,
};
