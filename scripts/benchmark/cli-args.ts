import { BENCHMARK_VERSION } from "./data.ts";
import { usageError } from "./errors.ts";

export type FlagValue = string | true;
export interface ParsedArgs {
  readonly positionals: string[];
  readonly flags: Readonly<Record<string, FlagValue>>;
}

export const USAGE = [
  `Norma benchmark harness ${BENCHMARK_VERSION}`,
  "",
  "Uso:",
  "  node scripts/benchmark.mjs validate-data [--block <search|integrity|agents|mcp-tools|proposal-language|fluency|all>] [--json]",
  "  node scripts/benchmark.mjs snapshot init --commit <sha> --linux-binary <path> [--windows-binary <path>] [--runs-dir <dir>] [--json]",
  "  node scripts/benchmark.mjs run --block <search|integrity> --snapshot-id <id> [--run-id <id>] [--runs-dir <dir>] [--operator <name>] [--json]",
  "  node scripts/benchmark.mjs run --block <search|integrity> --dev [--snapshot-id <id>] [--binary <path>] --runs-dir <temp-fuera-del-repo> [--run-id <id>] [--operator <name>] [--json]",
  "  node scripts/benchmark.mjs run --block proposal-language --golden-only --snapshot-id <id> [--run-id <id>] [--runs-dir <dir>] [--operator <name>] [--json]",
  "  node scripts/benchmark.mjs prepare-dsh --block <agents|mcp-tools|proposal-language|fluency> --snapshot-id <id> --run-id <id> --models <file> [--split dev|all] [--runs-dir <dir>]",
  "  node scripts/benchmark.mjs finalize-dsh --block <agents|mcp-tools|proposal-language|fluency> --run-id <id> --transcripts <dir> --rubric-scores <file> [--results <file>] [--runs-dir <dir>]",
  "",
  "Códigos de salida: 0 éxito/gates verdes, 1 datos inválidos o gate rojo, 2 uso incorrecto, 3 entorno/evidencia.",
].join("\n");

const BOOLEAN_FLAGS = new Set(["help", "json", "dev", "golden-only"]);
const VALUE_FLAGS = new Set([
  "block",
  "commit",
  "linux-binary",
  "windows-binary",
  "runs-dir",
  "snapshot-id",
  "binary",
  "run-id",
  "operator",
  "models",
  "split",
  "transcripts",
  "rubric-scores",
  "results",
]);

export function writeOut(text: string): void {
  process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
}

export function writeErr(text: string): void {
  process.stderr.write(text.endsWith("\n") ? text : `${text}\n`);
}

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, FlagValue> = {};
  let index = 0;
  while (index < argv.length) {
    const token = argv[index];
    index += 1;
    if (token === undefined) {
      continue;
    }
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }
    const name = token.slice(2);
    if (Object.hasOwn(flags, name)) {
      throw usageError(`Duplicate option --${name}`);
    }
    if (BOOLEAN_FLAGS.has(name)) {
      flags[name] = true;
      continue;
    }
    if (!VALUE_FLAGS.has(name)) {
      throw usageError(`Unknown option --${name}`);
    }
    const value = argv[index];
    if (value === undefined || value.startsWith("--")) {
      throw usageError(`Option --${name} requires a value`);
    }
    flags[name] = value;
    index += 1;
  }
  return { positionals, flags };
}

export function flagString(flags: Readonly<Record<string, FlagValue>>, name: string): string | undefined {
  const value = flags[name];
  return typeof value === "string" ? value : undefined;
}

export function requireFlag(flags: Readonly<Record<string, FlagValue>>, name: string): string {
  const value = flagString(flags, name);
  if (value === undefined) {
    throw usageError(`Missing required option --${name}`);
  }
  return value;
}

export function requireBlock(flags: Readonly<Record<string, FlagValue>>, allowed: ReadonlySet<string>): string {
  const block = requireFlag(flags, "block");
  if (!allowed.has(block)) {
    throw usageError(`Unsupported --block ${block}`);
  }
  return block;
}

export function noExtraPositionals(parsed: ParsedArgs, allowed: readonly string[]): void {
  if (JSON.stringify(parsed.positionals) !== JSON.stringify(allowed)) {
    throw usageError(`Unexpected command arguments: ${parsed.positionals.join(" ")}`);
  }
}

export function printJson(value: unknown): void {
  writeOut(JSON.stringify(value, null, 2));
}
