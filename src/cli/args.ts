import {
  COMMAND_SPECS,
  OPTION,
  OPTION_ALIASES,
  OPTION_KINDS,
  commandSpecAllowsFlag,
  commandSpecAllowsValue,
  isCliCommand,
} from "#cli/options.ts";
import { missingArgumentError, usageError } from "#cli/usage.ts";
import type { NormaError } from "#core/result.ts";
import { ERROR_PARAM_KEYS, USAGE_REASONS, type CliCommandName } from "#core/types.ts";

export interface ParsedCommandLine {
  readonly command: CliCommandName | undefined;
  readonly positionals: readonly string[];
  readonly values: ReadonlyMap<string, readonly string[]>;
  readonly flags: ReadonlySet<string>;
  readonly help: boolean;
  readonly version: boolean;
  readonly json: boolean;
  readonly lang: string | undefined;
  readonly root: string | undefined;
  readonly error: NormaError | undefined;
}

interface OptionToken {
  readonly name: string;
  readonly inlineValue: string | undefined;
}

interface ParseState {
  readonly argv: readonly string[];
  command: CliCommandName | undefined;
  readonly positionals: string[];
  readonly values: Map<string, string[]>;
  readonly flags: Set<string>;
  error: NormaError | undefined;
  index: number;
  afterDoubleDash: boolean;
}

const DOUBLE_DASH = "--";
const OPTION_PREFIX = "-";
const SINGLE_DASH = "-";
const EQUALS_SIGN = "=";

function splitOptionToken(token: string): OptionToken {
  const equalsIndex = token.indexOf(EQUALS_SIGN);
  if (equalsIndex === -1) {
    return { name: token, inlineValue: undefined };
  }
  return { name: token.slice(0, equalsIndex), inlineValue: token.slice(equalsIndex + 1) };
}

interface AppendValueInput {
  readonly state: ParseState;
  readonly option: string;
  readonly value: string;
}

function appendValue({ state, option, value }: AppendValueInput): void {
  const existing = state.values.get(option);
  if (existing === undefined) {
    state.values.set(option, [value]);
    return;
  }
  existing.push(value);
}

function addPositional(state: ParseState, token: string): void {
  if (state.command === undefined) {
    if (!isCliCommand(token)) {
      state.error = usageError(USAGE_REASONS.unknownCommand, { [ERROR_PARAM_KEYS.value]: token });
      return;
    }
    state.command = token;
    return;
  }
  state.positionals.push(token);
}

interface ConsumeOptionValueInput {
  readonly state: ParseState;
  readonly rawName: string;
  readonly inlineValue: string | undefined;
}

function consumeOptionValue({ state, rawName, inlineValue }: ConsumeOptionValueInput): void {
  if (inlineValue !== undefined) {
    appendValue({ state, option: OPTION_ALIASES[rawName] ?? rawName, value: inlineValue });
    state.index += 1;
    return;
  }
  const next = state.argv[state.index + 1];
  if (next === undefined) {
    state.error = usageError(USAGE_REASONS.missingValue, { [ERROR_PARAM_KEYS.option]: rawName });
    return;
  }
  appendValue({ state, option: OPTION_ALIASES[rawName] ?? rawName, value: next });
  state.index += 2;
}

function consumeOption(state: ParseState, token: string): void {
  const { name: rawName, inlineValue } = splitOptionToken(token);
  const kind = OPTION_KINDS[rawName];
  if (kind === undefined) {
    state.error = usageError(USAGE_REASONS.unknownOption, { [ERROR_PARAM_KEYS.option]: rawName });
    return;
  }
  if (kind === "flag") {
    if (inlineValue !== undefined) {
      state.error = usageError(USAGE_REASONS.unknownOption, { [ERROR_PARAM_KEYS.option]: rawName });
      return;
    }
    state.flags.add(OPTION_ALIASES[rawName] ?? rawName);
    state.index += 1;
    return;
  }
  consumeOptionValue({ state, rawName, inlineValue });
}

function validateAllowedOptions(state: ParseState): void {
  if (state.command === undefined) {
    return;
  }
  const command = state.command;
  for (const option of state.values.keys()) {
    if (!commandSpecAllowsValue(command, option)) {
      state.error = usageError(USAGE_REASONS.unknownOption, { [ERROR_PARAM_KEYS.option]: option });
      return;
    }
  }
  for (const flag of state.flags) {
    if (!commandSpecAllowsFlag(command, flag)) {
      state.error = usageError(USAGE_REASONS.unknownOption, { [ERROR_PARAM_KEYS.option]: flag });
      return;
    }
  }
}

function validatePositionals(state: ParseState): void {
  const command = state.command;
  if (command === undefined || state.flags.has(OPTION.help) || state.flags.has(OPTION.version)) {
    return;
  }
  const spec = COMMAND_SPECS[command];
  if (state.positionals.length < spec.minPositionals) {
    state.error = missingArgumentError(command);
    return;
  }
  if (state.positionals.length > spec.maxPositionals) {
    const unexpected = state.positionals[spec.maxPositionals];
    state.error = usageError(USAGE_REASONS.unexpectedArgument, {
      [ERROR_PARAM_KEYS.value]: unexpected ?? "",
    });
  }
}

function parseTokens(state: ParseState): void {
  while (state.index < state.argv.length && state.error === undefined) {
    const token = state.argv[state.index];
    if (token === undefined) {
      state.index += 1;
      continue;
    }
    if (state.afterDoubleDash) {
      addPositional(state, token);
      state.index += 1;
      continue;
    }
    if (token === DOUBLE_DASH) {
      state.afterDoubleDash = true;
      state.index += 1;
      continue;
    }
    if (token.startsWith(OPTION_PREFIX) && token !== SINGLE_DASH) {
      consumeOption(state, token);
      continue;
    }
    addPositional(state, token);
    state.index += 1;
  }
}

export function parseCommandLine(argv: readonly string[]): ParsedCommandLine {
  const state: ParseState = {
    argv,
    command: undefined,
    positionals: [],
    values: new Map(),
    flags: new Set(),
    error: undefined,
    index: 0,
    afterDoubleDash: false,
  };
  parseTokens(state);
  if (state.error === undefined) {
    validateAllowedOptions(state);
  }
  if (state.error === undefined) {
    validatePositionals(state);
  }
  const help = state.flags.has(OPTION.help);
  const version = state.flags.has(OPTION.version);
  if (state.error === undefined && state.command === undefined && !help && !version) {
    state.error = usageError(USAGE_REASONS.missingCommand);
  }
  return {
    command: state.command,
    positionals: state.positionals,
    values: state.values,
    flags: state.flags,
    help,
    version,
    json: state.flags.has(OPTION.json),
    lang: lastValueFromMap(state.values, OPTION.lang),
    root: lastValueFromMap(state.values, OPTION.root),
    error: state.error,
  };
}

function lastValueFromMap(values: ReadonlyMap<string, readonly string[]>, option: string): string | undefined {
  return values.get(option)?.at(-1);
}

export function optionValue(parsed: ParsedCommandLine, option: string): string | undefined {
  return lastValueFromMap(parsed.values, option);
}

export function optionValues(parsed: ParsedCommandLine, option: string): readonly string[] {
  return parsed.values.get(option) ?? [];
}

export function hasFlag(parsed: ParsedCommandLine, option: string): boolean {
  return parsed.flags.has(option);
}
