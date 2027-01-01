import { runCli } from "#cli/run.ts";
import type { CliEnvironment, McpLauncher } from "#cli/session.ts";
import { NormaError } from "#core/result.ts";
import { ENV_VARS, ERROR_CODES, EXIT_CODES } from "#core/types.ts";
import { DEFAULT_LOCALE, formatError } from "#i18n/index.ts";

async function readStdinText(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    if (Buffer.isBuffer(chunk)) {
      chunks.push(chunk);
      continue;
    }
    if (typeof chunk === "string") {
      chunks.push(Buffer.from(chunk, "utf8"));
    }
  }
  return Buffer.concat(chunks).toString("utf8");
}

function createProcessEnvironment(launchMcp: McpLauncher): CliEnvironment {
  return {
    argv: process.argv.slice(2),
    env: process.env,
    cwd: process.cwd(),
    isStdinTty: process.stdin.isTTY === true,
    readStdin: readStdinText,
    writeStdout: (text) => {
      process.stdout.write(text);
    },
    writeStderr: (text) => {
      process.stderr.write(text);
    },
    launchMcp,
  };
}

function handleInternalError(error: unknown): void {
  const internalError = new NormaError(ERROR_CODES.internal, {}, { cause: error });
  process.stderr.write(`${formatError(DEFAULT_LOCALE, internalError)}\n`);
  if (process.env[ENV_VARS.debug] === "1" && error instanceof Error) {
    process.stderr.write(`${error.stack ?? error.message}\n`);
  }
  process.exitCode = EXIT_CODES.failure;
}

export function runCliProcess(launchMcp: McpLauncher): void {
  try {
    runCli(createProcessEnvironment(launchMcp)).then((code) => {
      process.exitCode = code;
    }, handleInternalError);
  } catch (error) {
    handleInternalError(error);
  }
}
