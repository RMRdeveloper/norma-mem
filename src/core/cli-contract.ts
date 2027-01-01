import { ERROR_REASONS } from "#core/reasons.ts";

export const CLI_OPTIONS = {
  lang: "--lang",
  root: "--root",
  json: "--json",
  help: "--help",
  version: "--version",
} as const;

export const CLI_COMMAND_NAMES = [
  "init",
  "check",
  "search",
  "show",
  "list",
  "context",
  "propose",
  "review",
  "approve",
  "reject",
  "mcp",
  "help",
] as const;

export type CliCommandName = (typeof CLI_COMMAND_NAMES)[number];

export const USAGE_REASONS = {
  invalidLocale: ERROR_REASONS.invalidLocale,
  unknownOption: "unknown_option",
  missingValue: "missing_value",
  missingRequiredOption: "missing_required_option",
  missingArgument: "missing_argument",
  invalidOptionValue: "invalid_option_value",
  conflictingOptions: "conflicting_options",
  unexpectedArgument: "unexpected_argument",
  unknownCommand: "unknown_command",
  missingCommand: "missing_command",
} as const;

export type UsageReason = (typeof USAGE_REASONS)[keyof typeof USAGE_REASONS];
