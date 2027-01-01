import type { CliCommandName } from "#core/types.ts";
import { esCliHelp } from "#i18n/es-cli-help.ts";
import { esCliOutput } from "#i18n/es-cli-render.ts";
import { esCliReview } from "#i18n/es-cli-review.ts";
import type { CliMessages } from "#i18n/types.ts";

function commandHelp(command: CliCommandName): string {
  return esCliHelp.commands[command];
}

export const esCli: CliMessages = {
  versionLine: (version) => `norma ${version}`,
  help: esCliHelp.general,
  commandHelp,
  warnings: {
    invalidEnvLocale: (value, activeLocale) =>
      `Aviso: NORMA_LANG="${value}" no está soportado; se usa el locale "${activeLocale}".`,
  },
  bodyFileError: (path) => `No se pudo leer el archivo de cuerpo "${path}".`,
  ...esCliOutput,
  review: esCliReview,
};
