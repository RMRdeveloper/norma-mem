import { CLI_COMMAND_NAMES, CLI_OPTIONS, type CliCommandName } from "#core/types.ts";

export const OPTION = {
  root: CLI_OPTIONS.root,
  lang: CLI_OPTIONS.lang,
  json: CLI_OPTIONS.json,
  help: CLI_OPTIONS.help,
  version: CLI_OPTIONS.version,
  noAgents: "--no-agents",
  includeDeprecated: "--include-deprecated",
  raw: "--raw",
  limit: "--limit",
  status: "--status",
  kind: "--kind",
  id: "--id",
  ruleIdAlias: "--rule-id",
  title: "--title",
  body: "--body",
  bodyFile: "--body-file",
  owner: "--owner",
  tags: "--tags",
  scope: "--scope",
  relation: "--relation",
  clearRelations: "--clear-relations",
  source: "--source",
  rationale: "--rationale",
  author: "--author",
  by: "--by",
  note: "--note",
  reason: "--reason",
  noApprove: "--no-approve",
  readOnly: "--read-only",
} as const;

export type OptionName = (typeof OPTION)[keyof typeof OPTION];

export type OptionKind = "flag" | "value";

export const OPTION_KINDS: Readonly<Record<string, OptionKind>> = {
  [OPTION.root]: "value",
  [OPTION.lang]: "value",
  [OPTION.json]: "flag",
  [OPTION.help]: "flag",
  [OPTION.version]: "flag",
  [OPTION.noAgents]: "flag",
  [OPTION.includeDeprecated]: "flag",
  [OPTION.raw]: "flag",
  [OPTION.limit]: "value",
  [OPTION.status]: "value",
  [OPTION.kind]: "value",
  [OPTION.id]: "value",
  [OPTION.ruleIdAlias]: "value",
  [OPTION.title]: "value",
  [OPTION.body]: "value",
  [OPTION.bodyFile]: "value",
  [OPTION.owner]: "value",
  [OPTION.tags]: "value",
  [OPTION.scope]: "value",
  [OPTION.relation]: "value",
  [OPTION.clearRelations]: "flag",
  [OPTION.source]: "value",
  [OPTION.rationale]: "value",
  [OPTION.author]: "value",
  [OPTION.by]: "value",
  [OPTION.note]: "value",
  [OPTION.reason]: "value",
  [OPTION.noApprove]: "flag",
  [OPTION.readOnly]: "flag",
};

export const OPTION_ALIASES: Readonly<Record<string, string>> = {
  [OPTION.ruleIdAlias]: OPTION.id,
};

export const GLOBAL_VALUE_OPTIONS: readonly string[] = [OPTION.root, OPTION.lang];
export const GLOBAL_FLAG_OPTIONS: readonly string[] = [OPTION.help, OPTION.version];

export interface CommandSpec {
  readonly values: readonly string[];
  readonly flags: readonly string[];
  readonly minPositionals: number;
  readonly maxPositionals: number;
}

const NO_POSITIONALS = 0;
const UNBOUNDED_POSITIONALS = Number.POSITIVE_INFINITY;
const DEFAULT_MIN_POSITIONALS = 0;
const SINGLE_OPTIONAL_POSITIONAL = 1;
const SINGLE_REQUIRED_POSITIONAL = 1;

export const COMMAND_SPECS: Readonly<Record<CliCommandName, CommandSpec>> = {
  init: {
    values: [],
    flags: [OPTION.noAgents],
    minPositionals: NO_POSITIONALS,
    maxPositionals: NO_POSITIONALS,
  },
  check: {
    values: [],
    flags: [OPTION.json],
    minPositionals: NO_POSITIONALS,
    maxPositionals: NO_POSITIONALS,
  },
  search: {
    values: [OPTION.limit],
    flags: [OPTION.includeDeprecated, OPTION.json],
    minPositionals: SINGLE_REQUIRED_POSITIONAL,
    maxPositionals: UNBOUNDED_POSITIONALS,
  },
  show: {
    values: [],
    flags: [OPTION.raw, OPTION.json],
    minPositionals: SINGLE_REQUIRED_POSITIONAL,
    maxPositionals: SINGLE_REQUIRED_POSITIONAL,
  },
  list: {
    values: [OPTION.status],
    flags: [OPTION.json],
    minPositionals: NO_POSITIONALS,
    maxPositionals: NO_POSITIONALS,
  },
  context: {
    values: [OPTION.limit],
    flags: [OPTION.json],
    minPositionals: SINGLE_REQUIRED_POSITIONAL,
    maxPositionals: UNBOUNDED_POSITIONALS,
  },
  propose: {
    values: [
      OPTION.kind,
      OPTION.id,
      OPTION.title,
      OPTION.body,
      OPTION.bodyFile,
      OPTION.owner,
      OPTION.tags,
      OPTION.scope,
      OPTION.relation,
      OPTION.source,
      OPTION.rationale,
      OPTION.author,
    ],
    flags: [OPTION.clearRelations],
    minPositionals: DEFAULT_MIN_POSITIONALS,
    maxPositionals: NO_POSITIONALS,
  },
  review: {
    values: [OPTION.status],
    flags: [OPTION.json],
    minPositionals: DEFAULT_MIN_POSITIONALS,
    maxPositionals: SINGLE_OPTIONAL_POSITIONAL,
  },
  approve: {
    values: [OPTION.by, OPTION.note],
    flags: [],
    minPositionals: SINGLE_REQUIRED_POSITIONAL,
    maxPositionals: SINGLE_REQUIRED_POSITIONAL,
  },
  reject: {
    values: [OPTION.by, OPTION.reason],
    flags: [],
    minPositionals: SINGLE_REQUIRED_POSITIONAL,
    maxPositionals: SINGLE_REQUIRED_POSITIONAL,
  },
  mcp: {
    values: [],
    flags: [OPTION.noApprove, OPTION.readOnly],
    minPositionals: NO_POSITIONALS,
    maxPositionals: NO_POSITIONALS,
  },
  help: {
    values: [],
    flags: [],
    minPositionals: DEFAULT_MIN_POSITIONALS,
    maxPositionals: SINGLE_OPTIONAL_POSITIONAL,
  },
};

export function isCliCommand(value: string): value is CliCommandName {
  return CLI_COMMAND_NAMES.some((command) => command === value);
}

export const WORKSPACE_COMMAND_NAMES = [
  "check",
  "search",
  "show",
  "list",
  "context",
  "propose",
  "review",
  "approve",
  "reject",
] as const;

export type WorkspaceCommand = (typeof WORKSPACE_COMMAND_NAMES)[number];

export function isWorkspaceCommand(command: CliCommandName | undefined): command is WorkspaceCommand {
  return WORKSPACE_COMMAND_NAMES.some((candidate) => candidate === command);
}

export function commandSpecAllowsValue(command: CliCommandName, option: string): boolean {
  return GLOBAL_VALUE_OPTIONS.includes(option) || COMMAND_SPECS[command].values.includes(option);
}

export function commandSpecAllowsFlag(command: CliCommandName, option: string): boolean {
  return GLOBAL_FLAG_OPTIONS.includes(option) || COMMAND_SPECS[command].flags.includes(option);
}
