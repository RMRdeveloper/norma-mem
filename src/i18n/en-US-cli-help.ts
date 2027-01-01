import { CLI_OPTIONS, type CliCommandName } from "#core/types.ts";
import type { CliHelpMessages } from "#i18n/types.ts";

const general = (version: string): string =>
  `Norma ${version} — local-first business rules memory

Usage: norma <command> [options]

Commands:
  init      Initializes norma/ and the AGENTS.md block at the workspace root
  check     Verifies memory integrity (schemas, relations, ledger, and drift)
  search    Searches rules by text
  show      Shows a rule by ID
  list      Lists rules by status
  context   Returns business context for a task
  propose   Creates a change proposal pending human approval
  review    Lists proposals or shows one with its diff
  approve   Approves a proposal and applies the rule
  reject    Rejects a proposal without modifying the rule
  mcp       Starts the MCP server over stdio
  help      Shows general help or help for a command

Global options:
  ${CLI_OPTIONS.root} <dir>         Starting point to resolve the workspace (or folder for init)
  ${CLI_OPTIONS.lang} <es|en-US>    Interface language (default: es)
  ${CLI_OPTIONS.json}               JSON output on commands that support it
  ${CLI_OPTIONS.help}               Shows this help or the command help
  ${CLI_OPTIONS.version}            Shows the version

Examples:
  norma init --lang en-US
  norma context "maximum order discount"
  norma propose --kind create --id REG-DESC-001 --title "Maximum discount" --owner Sales --body "Cap of 15%."`;

const commands: Readonly<Record<CliCommandName, string>> = {
  init: `Usage: norma init [--no-agents] [--lang <es|en-US>] [--root <dir>]

Initializes a Norma workspace in the current directory (or --root): creates norma/ with config.json, README.md, rules/, proposals/, and ledger.jsonl, and adds the protocol block to AGENTS.md.

Options:
  --no-agents         Does not create or modify AGENTS.md
  --lang <es|en-US>   Workspace language (stored in config.json)
  --root <dir>        Folder to initialize (default: current directory)
  --help              Shows this help

Running init again is idempotent: it does not overwrite config.json or duplicate the AGENTS.md block.`,
  check: `Usage: norma check [--json]

Validates configuration, rules, proposals, ledger, and relations.
Exits with 1 when there are errors; 0 when there are none (warnings may exist).

Options:
  --json              Prints the report as a single JSON document
  --root <dir>        Starting point to resolve the workspace
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
  search: `Usage: norma search <query...> [--limit N] [--include-deprecated] [--json]

Searches rules by text with the local lexical engine.
Exits with 0 even when there are no matches.

Options:
  --limit N              Maximum number of results (1-50, default 5)
  --include-deprecated   Includes deprecated rules
  --json                 Prints the result as JSON
  --root <dir>           Starting point to resolve the workspace
  --lang <es|en-US>      Interface language
  --help                 Shows this help`,
  show: `Usage: norma show <id> [--json] [--raw]

Shows the metadata and body of an active or deprecated rule.

Options:
  --json              Prints the rule as JSON
  --raw               Prints the file as-is (incompatible with --json)
  --root <dir>        Starting point to resolve the workspace
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
  list: `Usage: norma list [--status active|deprecated|all] [--json]

Lists rules ordered by ID.

Options:
  --status <value>    Status filter: active (default), deprecated, or all
  --json              Prints the list as JSON
  --root <dir>        Starting point to resolve the workspace
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
  context: `Usage: norma context <task...> [--limit N] [--json]

Returns the relevant active rules for a task in Markdown.
Exits with 0 even when there are no matches.

Options:
  --limit N              Maximum number of rules (1-20, default 5)
  --json                 Prints the result as JSON
  --root <dir>           Starting point to resolve the workspace
  --lang <es|en-US>      Interface language
  --help                 Shows this help`,
  propose: `Usage: norma propose --id <rule_id> --title "<title>" [options]

Creates a proposal pending human approval. It does not modify rules or ledger.

Options:
  --kind create|update|deprecate   Proposal kind (default: create)
  --id <rule_id>                   Target rule (alias: --rule-id) (required)
  --title "<title>"                Proposed title (required for create)
  --body "<text>"                  Proposed body
  --body-file <path|->             Reads the body from a file or stdin
  --owner "<role>"                 Owner (required for create)
  --tags a,b                       Comma-separated tags
  --scope a,b                      Comma-separated scope
  --relation <type>:<target>       Typed relation (repeatable)
  --clear-relations                Leaves the relations list empty on update
  --source "<reference>"           Documentary source
  --rationale "<text>"             Reason for the proposal
  --author "<name>"                Author (default: NORMA_AUTHOR, USER, or unknown)
  --root <dir>                     Starting point to resolve the workspace
  --lang <es|en-US>                Interface language
  --help                           Shows this help

If neither --body nor --body-file is given and stdin is not a terminal, the body is read from stdin.
Relation types: depends_on, exception_to, supersedes, refines, part_of, related_to.`,
  review: `Usage: norma review [<proposal_id>] [--status pending|approved|rejected|all] [--json]

Without an ID, lists proposals (pending only by default).
With an ID, shows the full record, the diff for updates, and the next steps.

Options:
  --status <value>    List filter: pending (default), approved, rejected, or all
  --json              Prints the proposal or the list as JSON
  --root <dir>        Starting point to resolve the workspace
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
  approve: `Usage: norma approve <proposal_id> --by "<name>" [--note "<text>"]

Approves a pending proposal: applies the rule, appends the ledger entry, and marks the proposal as approved. For people only.

Options:
  --by "<name>"       Person who approves (required)
  --note "<text>"     Approval note (maximum 2000 characters)
  --root <dir>        Starting point to resolve the workspace
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
  reject: `Usage: norma reject <proposal_id> --by "<name>" [--reason "<text>"]

Rejects a pending proposal and records the decision in the ledger without modifying the rule. For people only.

Options:
  --by "<name>"       Person who rejects (required)
  --reason "<text>"   Rejection reason (maximum 2000 characters)
  --root <dir>        Starting point to resolve the workspace
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
  mcp: `Usage: norma mcp [--no-approve | --read-only] [--root <dir>] [--lang <es|en-US>]

Starts the MCP server over stdio. By default it exposes every tool; --no-approve and --read-only restrict the profile.

Options:
  --no-approve        Profile without approve, reject, or initialize
  --read-only         Read-only profile
  --root <dir>        Starting folder to resolve or initialize the workspace
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
  help: `Usage: norma help [<command>]

Shows general help or help for a command.

Options:
  --lang <es|en-US>   Interface language
  --help              Shows this help`,
};

export const enUSCliHelp: CliHelpMessages = { general, commands };
