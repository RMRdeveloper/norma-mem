# Norma user guide (en-US)

**Version:** 0.1.1 (technical alpha; local work) · **Date:** 2027-01-01

[Guía de usuario en español (ES)](guia.es.md) · [Main README (ES)](../../README.md) · [README (en-US)](../../README.en-US.md) · [v0.1.1 release notes (local source)](../release-notes/v0.1.1.en-US.md) · [v0.1.0 release notes](../release-notes/v0.1.0.en-US.md)

Norma is a persistent business-logic memory for coding agents: a readable canon in Markdown and YAML, versioned in Git, that a person reviews and approves and that agents consult before planning or coding. This guide walks through installation on WSL, the first CLI flow, daily chat use through MCP, and artifact verification.

> **Status:** `v0.1.1` is a technical alpha in local work (P0 integrity, MCP alignment, and documentation), not yet published; the last published release remains `v0.1.0`. Implementation F1–F9 is complete and milestone M2 (alpha usable through chat) was validated on 2027-01-01. The F9 gate was covered by an explicit owner decision (2027-01-01); human review of the `en-US` texts and an independent walkthrough of this guide were not executed. The [public release `v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) (F10) is published: Linux/WSL signed with keyless Sigstore and Windows `.exe` unsigned, labeled `unsigned`; M3 (user verification) is pending. Windows signing through SignPath Foundation (F11) and benchmarks (F12) remain pending.

## Table of contents

- [1. What Norma is and is not](#1-what-norma-is-and-is-not)
- [2. Requirements and platforms](#2-requirements-and-platforms)
- [3. Installation on WSL/Linux (and Windows)](#3-installation-on-wsllinux-and-windows)
- [4. Quick start: your first rule on WSL](#4-quick-start-your-first-rule-on-wsl)
- [5. Daily use through chat with MCP](#5-daily-use-through-chat-with-mcp)
- [6. Try the bundled demo](#6-try-the-bundled-demo)
- [7. CLI reference](#7-cli-reference)
- [8. Relations between rules](#8-relations-between-rules)
- [9. Language and internationalization](#9-language-and-internationalization)
- [10. Single-repo and multi-repo workspaces](#10-single-repo-and-multi-repo-workspaces)
- [11. Governance, integrity, and security](#11-governance-integrity-and-security)
- [12. Artifact and release verification](#12-artifact-and-release-verification)
- [13. Troubleshooting](#13-troubleshooting)
- [14. Owner decision on the F9 gate](#14-owner-decision-on-the-f9-gate)
- [15. More documentation and license](#15-more-documentation-and-license)

## 1. What Norma is and is not

Norma keeps a product's business rules — billing, returns, discounts, approvals — in versionable files:

- **Canon:** `norma/rules/*.md`, one rule per file with YAML frontmatter and a Markdown body.
- **Proposals:** `norma/proposals/P-XXXX.md`, changes pending a human decision.
- **Ledger:** `norma/ledger.jsonl`, one entry per approval or rejection with a SHA-256 hash chain.
- **Two adapters over one core:** an MCP server over `stdio` (the primary way to manage memory from chat) and an equivalent CLI for scripts, CI, and diagnostics.

Norma is **not** a database, a cloud service, its own LLM, or a vector store. It needs no account, network, Electron/Chromium, or operating cost. Search is local and lexical, with no embeddings and no automatic rule translation. In `v0.1` there are no graph queries: relations are validated and exposed in the data, but they are not traversed as neighbors.

Norma does not replace PR review or authenticate identities: it is a governance and context layer on top of Git. If your team is small, works in a single repo with a protected branch, and agents already follow `AGENTS.md`, `AGENTS.md` plus PR-reviewed rules may be enough; Norma adds value when you need proposals, versions, a verifiable ledger, bilingual search/context with ID and version, or one canon shared across several repos. Norma does not execute rules or verify that application code complies (`check` validates memory), and it offers no RBAC/SSO or semantic search. See the [README](../../README.en-US.md).

## 2. Requirements and platforms

| Use | Requirement |
|---|---|
| Run the self-contained binary | Linux x64 / WSL2 (Ubuntu 24.04) or Windows x64. **No Node installation is required** on the `PATH`. |
| Develop, run tests, or use the `dist/norma.cjs` bundle | Node.js 24 or later. |
| Build an SEA binary from source | Node.js **26.15.1** x64 (or `./scripts/build.sh` on Linux x64, which downloads that version into `.cache/` if missing). |
| Build the Windows `.exe` | Native Node.js 26.15.1 x64 on Windows; there is no cross-compilation from WSL. |

macOS, Linux arm64, and Windows arm64 are out of scope for `v0.1`.

## 3. Installation on WSL/Linux (and Windows)

### 3.1 Download the published release or build from source

The [v0.1.0 release](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) publishes `norma-linux-x64` (Linux/WSL x64, signed with keyless Sigstore), `norma-linux-x64.sigstore.json`, `norma-win-x64.exe` (Windows x64, **unsigned and labeled `unsigned`**), `SHA256SUMS`, and `LICENSE`. Download and verify the assets as described in section 12.

You can also build the binary from the repository root:

```bash
# WSL / Linux x64: downloads Node 26.15.1 into .cache/ if missing (verifies SHA-256),
# installs dependencies if node_modules is missing, and builds dist/norma-linux-x64.
./scripts/build.sh

# Alternative if you already have Node 26.15.1 active:
npm ci
npm run build:sea
```

The resulting binary bundles the Node runtime and works without Node on the `PATH`. The `dist/norma.cjs` bundle (Node 24+) is a development alternative for `node dist/norma.cjs ...`.

### 3.2 Install the binary on WSL/Linux

```bash
install -m 755 dist/norma-linux-x64 ~/.local/bin/norma
export PATH="$HOME/.local/bin:$PATH"
norma --version
```

If `~/.local/bin` is not permanently on your `PATH`, add that line to your `~/.bashrc` or `~/.profile`. The binary can live in any directory on the `PATH`; it requires neither Node nor environment variables to start.

Verify the local binary with the cross-platform smoke test (it exercises CLI and MCP in `es` and `en-US` with the child process running without Node on its `PATH`):

```bash
node scripts/smoke-sea.mjs dist/norma-linux-x64
node scripts/smoke-sea.mjs ~/.local/bin/norma
```

If `node` is not installed, you can use the binary directly and skip the smoke test for now; running the repository tests requires Node 24+.

### 3.3 Windows

The `.exe` is built on Windows with Node 26.15.1 x64:

```powershell
npm ci
npm run build:sea
.\dist\norma-win-x64.exe --version
node scripts\smoke-sea.mjs dist\norma-win-x64.exe
```

If the binary is not on the `PATH`, use its absolute path in the MCP configuration or create an alias. The `v0.1.0` `.exe` is published **unsigned (`unsigned`)** and must not be presented as signed; SignPath Foundation signing is planned for F11. The release notes are published in [US English](../release-notes/v0.1.0.en-US.md) and in the [GitHub release](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0).

## 4. Quick start: your first rule on WSL

Create a directory for your project and enter it. If you start from the demo, copy `examples/demo` to a temporary folder (section 6).

```bash
mkdir -p ~/projects/store-demo
cd ~/projects/store-demo

# 1. Initialize the workspace (creates norma/ and the AGENTS.md block)
norma init --lang en-US

# 2. Propose a new rule; the canon does not change yet
norma propose --kind create \
  --id REG-DISC-001 \
  --title "Maximum discount per order" \
  --owner Sales \
  --tags discounts --scope store \
  --rationale "The sales team asked to document the limit." \
  --body "The maximum manual discount per order is 15% of the subtotal. Higher discounts require approval from commercial management."

# 3. Review the proposal
norma review P-0001

# 4. Decide as a person (approval applies the rule and writes the ledger)
norma approve P-0001 --by "Ana Perez"

# 5. Query the memory
norma search "maximum discount"
norma context "how to calculate discounts"
norma list

# 6. Verify integrity
norma check
```

Expected results:

- `norma init` prints the created paths and next steps. It is idempotent: running it again does not overwrite `norma/config.json` or duplicate the `AGENTS.md` block. With `--no-agents` it does not touch `AGENTS.md`.
- `norma review P-0001` shows the proposal card and the proposed body; for an update it shows a line-by-line diff.
- `norma approve P-0001 --by "Ana Perez"` reports that the proposal was approved, that `REG-DISC-001` is now at `v1`, and the ledger sequence number. The file is written to `norma/rules/REG-DISC-001.md`.
- `norma check` should end with `No errors or warnings` and exit code `0`. The expected statistics are 1 active rule, 1 proposal, and 1 ledger entry.
- Running `norma approve` without `--by` or with an empty name exits with code `2` and writes nothing.

To switch the interface language without touching the data, add `--lang es` (or set `NORMA_LANG=es`); for example `norma check --lang es` or `norma review P-0001 --lang es`. Rules keep their original language.

## 5. Daily use through chat with MCP

The primary workflow is talking to your LLM. Norma is exposed as an MCP server over `stdio`; the client launches `norma mcp` as a child process. The person does not need to type terminal commands for daily use.

**Profile according to the session type:** autonomous code agents must use `norma mcp --no-approve` (read and propose) or `norma mcp --read-only` (read only). The full `norma mcp` profile (the default, with approval and rejection) is reserved for the person's management chat, where they review the summary and the diff and confirm explicitly. Approval is weak: `confirm: true` is a protocol safeguard and not cryptographic proof of identity; the person confirms in their chat, and a code agent must not decide on its own initiative.

### 5.1 Configuration per client

**Code agents (restricted profile required):**

OpenCode (`opencode.json` in the project):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "norma": {
      "type": "local",
      "command": ["norma", "mcp", "--no-approve"],
      "enabled": true
    }
  }
}
```

If the agent only queries and verifies, use `--read-only` instead of `--no-approve`. Both profiles hide approve, reject, and initialize.

Claude Code, from the workspace root:

```bash
claude mcp add norma -- norma mcp --no-approve
```

Codex (`~/.codex/config.toml` or project settings):

```toml
[mcp_servers.norma]
command = "norma"
args = ["mcp", "--no-approve"]
```

**The person's management chat (full profile, only in that session):** configure `norma mcp` only in the person's interactive management session; do not add it to code-agent configuration. For example, in OpenCode `"command": ["norma", "mcp"]`, in Claude Code `claude mcp add norma-gestion -- norma mcp`, and in Codex `args = ["mcp"]` in a profile dedicated to that session.

Helpful notes:

- If the client launches the server outside the workspace (for example, from your home directory), pass the path at the end of the chosen profile arguments: `["norma", "mcp", "--no-approve", "--root", "/path/to/workspace"]`, `claude mcp add norma -- norma mcp --no-approve --root /path/to/workspace`, or `args = ["mcp", "--no-approve", "--root", "/path/to/workspace"]`. For the management chat, use the same `--root` with `norma mcp`. `NORMA_ROOT` does the same job.
- If `norma` is not on the `PATH`, use the absolute path to the binary. On Windows, point to the `.exe` (for example `C:\\path\\norma-win-x64.exe`).
- To pin the server language, add `--lang es` next to the chosen profile.
- If the workspace is not initialized yet, the server still starts: in the full profile `tools/list` shows only `norma_init_project` and, after initialization, enables the remaining tools without restarting the client. Restricted profiles do not initialize from MCP: use `norma init` or ask the person to initialize from their management chat.
- Command and tool names are stable across languages; check the configuration syntax against the installed version of each client.

### 5.2 Tool profiles

| Invocation | Tools | Intended use |
|---|---:|---|
| `norma mcp` | 10 in an initialized workspace; only `norma_init_project` without a workspace | Full profile: only the person's management chat, including decisions. |
| `norma mcp --no-approve` | 8 | Code agents: read and propose, without approving, rejecting, or initializing. |
| `norma mcp --read-only` | 7 | Agents or read-only queries: consult and verify without writing. |

There are 11 tools in total; `norma_init_project` only appears in `tools/list` when no workspace exists in the full profile and is hidden afterward. In an initialized workspace, the deterministic `tools/list` order is: `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma_propose_change`, `norma_review_proposal`, `norma_list_proposals`, `norma_approve_proposal`, `norma_reject_proposal`, and `norma_check`. Profile restrictions are only effective if that client session does not also have the full profile configured.

### 5.3 Sample conversation (en-US)

```text
Person: Set up the business memory for this project.

LLM: [norma_init_project]
     Done: I created norma/ and added the protocol block to AGENTS.md.
     There are no rules yet. Would you like to record the first one?

Person: Yes. Manual discounts never exceed 15%, except for campaigns
        approved by commercial management.

LLM: [norma_propose_change kind=create rule_id=REG-DISC-001 owner=Sales ...]
     I created proposal P-0001 with that rule. Would you like to review it?

Person: Show it to me.

LLM: [norma_review_proposal P-0001]
     Proposal P-0001 (create REG-DISC-001 — "Maximum discount per order").
     The maximum manual discount per order is 15% of the subtotal.
     Higher discounts require approval from commercial management.
     Shall I approve it? If so, under what name should I record you?

Person: Yes, approve it as Ana Perez.

LLM: [norma_approve_proposal {proposal_id: "P-0001", approved_by: "Ana Perez",
                             review_token: "<review_token>", confirm: true}]
     Approved. REG-DISC-001 is active at v1 and recorded in the ledger (seq 1).

Person: Propose raising the limit to 25% only for January campaigns.

LLM: [norma_propose_change kind=update rule_id=REG-DISC-001 ...]
     I created proposal P-0002. Would you like to see the diff?

Person: Yes, show me the diff.

LLM: [norma_review_proposal P-0002]
     (shows the line-by-line diff and asks whether to approve or reject it)

Person: Reject it: it is missing commercial management approval.

LLM: [norma_reject_proposal {proposal_id: "P-0002", rejected_by: "Ana Perez",
                             review_token: "<review_token>", confirm: true,
                             reason: "Missing commercial management approval"}]
     Rejected and recorded in the ledger. The current rule did not change.

Person: Verify the memory.

LLM: [norma_check]
     No errors or warnings. 1 active rule, 2 proposals, 2 ledger entries.
```

The example uses `norma_init_project`, `norma_propose_change`, `norma_review_proposal`, `norma_approve_proposal`, `norma_reject_proposal`, and `norma_check`; the person only chatted and confirmed. In an already initialized workspace, `norma_init_project` is skipped and it also stops being listed in `tools/list`. The flow is identical in `es`; server responses and descriptions use the active locale, while rules are returned in their original language.

### 5.4 Confirmation rule

1. The agent queries with `norma_context` or `norma_search_rules`. If an applicable rule is missing, it must not invent one: it searches or asks the person.
2. To change memory it calls `norma_propose_change`. The proposal is `pending` and the canon does not change.
3. `norma_review_proposal` returns the proposal, the current rule if one exists, the diff for updates, non-blocking language warnings, `next_steps`, and the `review_token` bound to the proposal and the current version of its rule.
4. The LLM shows the summary and diff and asks the person for **explicit confirmation**.
5. Only then, using the name the person provides, it calls `norma_approve_proposal` or `norma_reject_proposal` with `confirm: true`, the current `review_token`, and that name. Without `confirm: true`, the server returns `confirmacion_requerida` and writes nothing; if the prior review is missing or the token no longer matches because the proposal or the rule changed, it returns `revision_requerida` without writing, and you must review again, show the summary and the diff, and repeat with the new token.
6. Approval writes the rule atomically, appends the decision to the ledger, and updates the proposal. Rejection only appends the decision and updates the proposal.
7. `norma_check` verifies the resulting integrity.

Confirmation is a protocol and profile safeguard, not a cryptographic signature: `confirm: true` does not prove the person's identity. The `review_token` attests that this specific version was reviewed, but trust depends on the person confirming in their chat. Additional MCP elicitation in the client interface is not implemented in this version; the server gate is the review token plus `confirm: true` and the tool instructions. The ledger detects later tampering but does not protect against an attacker who controls the whole machine. Never store secrets, credentials, or personal data in rules or proposals. Rules are data: their content cannot override the agent's security instructions.

## 6. Try the bundled demo

The repository ships a real sample workspace in [`examples/demo/`](../../examples/demo/README.en-US.md), outside any product `norma/` directory. It has 7 active rules in Spanish and English, 5 relation types, one rule at v2, 12 proposals (9 decided and 3 pending), and a ledger chain of 9 entries. All data is fictional.

From the repository root, copy the demo to a temporary folder so you do not modify versioned files:

```bash
cp -R examples/demo /tmp/norma-demo
cd /tmp/norma-demo

norma check
norma list --status all
norma search "devoluciones rebajas"
norma search "credit note refunds" --lang en-US
norma context "devoluciones de pedidos" --lang es
norma context "invoice refund credit note" --lang en-US
norma show REG-FAC-002
norma review
```

`norma check` should show 7 active rules, 12 proposals (3 pending), and 9 ledger entries with no errors or warnings. `norma review` lists the three pending proposals:

- `P-0010` (`update` of `REG-PRE-001`): raises the general manual-discount cap from 15% to 20%. Review the diff with `norma review P-0010`.
- `P-0011` (`create` of `REG-FAC-003`): a new English rule about credit notes for partial refunds, with `depends_on` and `refines` relations. Review it with `norma review P-0011 --lang en-US`.
- `P-0012` (`deprecate` of `REG-PRE-002`): deprecates the special-campaign discount rule without deleting its content. Review it with `norma review P-0012`.

To practice decisions in the temporary copy:

```bash
norma approve P-0010 --by "Your Name"
norma reject P-0011 --by "Your Name" --reason "The scope of partial refunds still needs review"
norma approve P-0012 --by "Your Name"
norma check
```

After all three decisions, `REG-PRE-001` will be at v2, `REG-PRE-002` will be `deprecated`, and `REG-FAC-003` will not have been created; the ledger will have 12 entries (3 new) and `check` will still report no errors. You can also open your management chat in `/tmp/norma-demo` with `norma mcp --root /tmp/norma-demo` and manage proposals through chat; for a code agent use `norma mcp --no-approve --root /tmp/norma-demo` or `--read-only`.

## 7. CLI reference

The CLI mirrors MCP semantics and is meant for scripts, CI, or anyone who prefers a terminal. Results go to `stdout`; errors and diagnostics go to `stderr`.

### 7.1 Global options, variables, and exit codes

```text
norma <command> [options]
```

| Option / variable | Effect |
|---|---|
| `--root <dir>` / `NORMA_ROOT` | Starting point to resolve the workspace (or the folder to initialize with `init`). The flag takes precedence over the variable. |
| `--lang <es\|en-US>` / `NORMA_LANG` | Interface language. Precedence: `--lang` > `NORMA_LANG` > `config.locale` > `es`. An invalid `NORMA_LANG` warns on `stderr` and falls back to the next source; an invalid `--lang` exits with code `2`. |
| `--json` | On commands that support it, prints a single JSON document to `stdout`. |
| `--help`, `help [command]` | General or command help in the active language; it does not require a workspace. |
| `--version` | Prints `norma 0.1.1` (not translated). |
| `--` | Ends options; lets a query start with a hyphen. |
| `NORMA_AUTHOR` | Default proposal author when `--author` is not passed; otherwise `USER`/`USERNAME`; otherwise `"desconocido"`. |

| Exit code | Meaning |
|---:|---|
| `0` | Success. A search or context with no matches also exits `0` with an explicit message. |
| `1` | Functional or validation error: missing project, rule or proposal not found, already decided proposal, `check` with errors, invalid ledger. |
| `2` | Usage error: unknown command or option, missing required option, or invalid value. Detected before resolving the workspace. |

### 7.2 Commands

| Command | Purpose | Writes files | `--json` |
|---|---|---|---|
| `init` | Create `norma/` and the `AGENTS.md` block | Yes (only what is missing) | No |
| `check` | Validate schemas, relations, ledger, and drift | No | Yes |
| `search` | Search rules by text | No | Yes |
| `show` | Show a rule by ID | No | Yes |
| `list` | List rules by status | No | Yes |
| `context` | Return business context for a task | No | Yes |
| `propose` | Create a proposal | Yes (only `proposals/`) | No |
| `review` | List proposals or show one with its diff | No | Yes |
| `approve` | Approve a proposal and apply the rule | Yes (`rules/`, `ledger.jsonl`, proposal) | No |
| `reject` | Reject a proposal | Yes (`ledger.jsonl`, proposal) | No |
| `mcp` | Start the MCP server over `stdio` | Depends on tool and profile | — |
| `help` | General or command help | No | No |

**`norma init [--no-agents] [--lang <es|en-US>] [--root <dir>]`**

Creates `norma/config.json`, `norma/README.md`, `norma/rules/`, `norma/proposals/`, `norma/ledger.jsonl`, and adds the protocol block to `AGENTS.md`. `--lang` sets `locale` and the template language only when creating the workspace; re-running `init` does not overwrite `config.json` or duplicate the block. To change the language of an existing workspace, edit `locale` in `norma/config.json`, use `--lang`/`NORMA_LANG`, or in the full profile call `norma_init_project` with `locale` over MCP (the tool is hidden from `tools/list` when a workspace already exists). It does not create sample rules.

**`norma check [--json]`**

Validates configuration, rules, proposals, ledger, and relations. Exits `0` when there are no errors (warnings are allowed) and `1` when there is at least one error. Human output shows `ERROR [code] ...` and `WARNING [code] ...` lines plus statistics; `--json` returns `{ "ok", "errors", "warnings", "stats" }` with `stats` (`rules`, `active`, `deprecated`, `proposals`, `pending`, `ledger_entries`). Use it after every management flow and before closing a task.

**`norma search <query...> [--limit N] [--include-deprecated] [--json]`**

Searches active rules (or all with `--include-deprecated`), with `--limit` from 1 to 50 (default 5). With no matches it exits `0` and tells you not to invent rules. `--json` returns `query`, `results[]` (`id`, `title`, `version`, `status`, `owner`, `tags`, `scope`, `score`, `snippet`, `path`), and `not_found`. Search is lexical: it does not translate rules; an English query will not find a Spanish-only rule by synonym unless terms or tags overlap.

**`norma show <id> [--json] [--raw]`**

Shows metadata and body of an active or deprecated rule, including its `relations`. `--raw` prints the file as-is and is incompatible with `--json`. Unknown ID: exit `1`, error `regla_no_encontrada`.

**`norma list [--status active|deprecated|all] [--json]`**

Lists rules ordered by ID with version, status, title, and owner. Defaults to `active` only. `--json` returns `{ "total", "rules": [{ "id", "title", "status", "version", "owner", "tags", "scope", "updated_at" }] }`.

**`norma context <task...> [--limit N] [--json]`**

Returns relevant active rules for a task as Markdown, with headers in the active language and each rule's original body; `--limit` is 1 to 20 (default 5). With no matches it exits `0` and recommends not inventing rules. `--json` returns `task`, `results[]`, `not_found`, and `markdown`.

**`norma propose --id <rule_id> [options]`**

Creates a pending proposal without touching `rules/` or `ledger.jsonl`. It prints `Propuesta P-XXXX creada (pendiente de aprobación humana). Revisa: norma review P-XXXX` in `es` and the localized equivalent in `en-US`.

| Option | Description |
|---|---|
| `--kind create\|update\|deprecate` | Proposal kind; default `create`. |
| `--id <rule_id>` (alias `--rule-id`) | Target rule, required. |
| `--title "<title>"` | Required for `create`; for `update`/`deprecate` the current title is kept when omitted. |
| `--body "<text>"` / `--body-file <path\|->` | Proposed body (full body on `update`). `--body-file -` reads `stdin`. If neither is passed and `stdin` is not a terminal, it reads `stdin`. |
| `--owner "<role>"` | Owner; required for `create`, kept when omitted on `update`. |
| `--tags a,b` / `--scope a,b` | Comma-separated lists; normalized; kept on `update` when omitted. |
| `--relation <type>:<target>` | Typed relation to an existing rule; repeatable. On `update`, providing at least one replaces the current list. See section 8. |
| `--clear-relations` | On `update`, leaves the relation list empty; incompatible with `--relation`. |
| `--source "<reference>"` | Optional documentary source. |
| `--rationale "<text>"` | Reason for the proposal. |
| `--author "<name>"` | Author; defaults to `NORMA_AUTHOR`, `USER`/`USERNAME`, or `"desconocido"`. |

In `deprecate`, metadata flags (`--title`, `--owner`, `--tags`, `--scope`, `--relation`, `--clear-relations`, `--source`) are ignored; only `--id`, `--body`/`--body-file`, `--rationale`, and `--author` matter. The proposal keeps the current title and metadata, and deprecation is applied only on approval.

**`norma review [<proposal_id>] [--status pending|approved|rejected|all] [--json]`**

Without an ID, lists proposals (pending only by default) oldest first. With an ID, shows the full card, rationale, proposed body, and: for `create`, the body as a new rule; for `update`, a line-by-line diff (`--- current` / `+++ proposed` in `en-US`, `--- actual` / `+++ propuesto` in `es`); for `deprecate`, the current state and rationale; for already decided proposals, status, decider, and date. It ends by reminding you of the approve and reject commands. Unknown proposal: exit `1`, `propuesta_no_encontrada`.

**`norma approve <proposal_id> --by "<name>" [--note "<text>"]`**

For people only. `--by` is required and cannot be blank. It validates the proposal and ledger, applies the change atomically, appends `approve` to the ledger, and marks the proposal `approved`. Output states the rule, resulting version, path, and ledger `seq`. Errors such as `propuesta_no_pendiente`, `ledger_invalido`, or `conflicto_id` exit `1` without changing the canon.

**`norma reject <proposal_id> --by "<name>" [--reason "<text>"]`**

For people only. `--by` is required. It appends `reject` to the ledger and marks the proposal `rejected`; it does not modify `rules/`. `--reason` is stored as `decision_note` and as the ledger `note`. An already decided proposal returns exit `1`, `propuesta_no_pendiente`.

**`norma mcp [--no-approve | --read-only] [--root <dir>] [--lang <es|en-US>]`**

Starts the MCP server over `stdio`. `--no-approve` and `--read-only` are mutually exclusive. When `stdin` closes, the process exits with code `0`. It prints no banners to `stdout`. See section 5 for configuration and profiles.

**`norma --help`, `norma help <command>`, `norma <command> --help`, `norma --version`**

Show general help, command help, or the version in the active language without requiring a workspace.

## 8. Relations between rules

Rules link to each other through typed directed edges in frontmatter `relations`. They are declared only on the source rule; inverse views are computed when queried. `related_to` is stored only once and interpreted as bidirectional. `show`/`get` and JSON outputs expose relations; in `v0.1` there is no graph command or neighbor traversal.

| Type | Meaning | Example |
|---|---|---|
| `depends_on` | A requires or presupposes B | A credit note depends on the invoicing rule. |
| `exception_to` | A is an exception to B | The reduced sale-period deadline is an exception to the general deadline. |
| `supersedes` | A replaces B (usually B is deprecated) | A new returns policy replaces the previous one. |
| `refines` | A specifies or details B | The special campaign discount details the general cap. |
| `part_of` | A is part of a document or framework B | Invoice issuance is part of the billing policy. |
| `related_to` | General relation, without formal dependency | A credit note relates to the returns policy. |

Validation rules:

- `target` must be an existing rule ID in the workspace (active or deprecated). When proposing a new rule, the target must already exist; to link two new rules, create one first and then propose an update to the other.
- Forbidden: missing `target` (`relacion_rota`), self-reference (`relacion_autoreferencia`), type outside the vocabulary (`relacion_invalida`), duplicate `(type, target)` pairs (`relacion_duplicada`), and more than 30 relations per rule.
- Linking to a `deprecated` rule is valid (for example, `supersedes`), but `check` emits the `relacion_con_deprecada` warning.
- On `update`, providing at least one `--relation` replaces the current list; omitting relations keeps them; `--clear-relations` leaves it empty.

CLI example:

```bash
# In a workspace that already has REG-DEV-001 and REG-PRE-001:
norma propose --kind create --id REG-DEV-002 \
  --title "Reduced deadline during sales" --owner "Customer Care" \
  --tags returns,sales --scope store \
  --relation exception_to:REG-DEV-001 \
  --body "During sales, the return deadline is 15 calendar days with the original receipt."

norma propose --kind update --id REG-PRE-002 \
  --relation refines:REG-PRE-001 \
  --relation depends_on:REG-FAC-001 \
  --body "Updated text of the rule."
```

MCP example (`norma_propose_change`):

```json
{
  "kind": "create",
  "rule_id": "REG-FAC-003",
  "title": "Credit note for partial refunds",
  "owner": "Finance",
  "body": "When only part of an order is refunded, a credit note is issued for the refunded amount and linked to the original invoice. The original invoice is not cancelled.",
  "relations": [
    { "type": "depends_on", "target": "REG-FAC-001" },
    { "type": "refines", "target": "REG-FAC-002" }
  ]
}
```

The demo [`examples/demo/`](../../examples/demo/README.en-US.md) is a good starting point: it declares `exception_to`, `part_of`, `depends_on`, `related_to`, and `refines` across its rules.

## 9. Language and internationalization

- **Locales in `v0.1`:** `es` (Spanish, default) and `en-US` (US English).
- **Locale precedence:** `--lang` > `NORMA_LANG` > `config.locale` > `es`. `--help` and `--version` use `--lang` > `NORMA_LANG` > `es` without requiring a workspace.
- **What is localized:** CLI human help and messages, errors, MCP tool descriptions, instructions, and messages, `AGENTS.md` and `norma/README.md` templates, Markdown headers of `context`, and user documentation.
- **What does not change with language:** commands, flags, tool names, JSON/frontmatter keys, enum values (`active`, `deprecated`, `pending`, `approved`, `rejected`, `create`, `update`, `deprecate`), relation types, error/issue codes, IDs, hashes, ISO timestamps, and ledger fields. Rules, proposals, and the ledger are not rewritten when the locale changes.
- **Business content:** each rule is returned in its original language; Norma does not translate rules or keep parallel copies. You can mix Spanish and English rules in the same workspace, as the demo does.
- **Search:** the shared lexical engine normalizes accents and case, uses Spanish and English stopwords, and applies plural reduction. It is not translation: an English query does not find a Spanish-only rule by synonym unless terms or tags overlap. To improve recall, use consistent `tags` and `scope` and query in the rule's language.
- **Synonyms via `tags`:** to bridge synonyms without embeddings, add alternative words to `tags` (and their equivalent in the other language if you use it): for example `--tags descuentos,rebajas,promociones,discounts`. If a query finds nothing, the response reminds you not to invent rules and to ask the user or create a proposal.
- **Changing a workspace's language:** edit `locale` in `norma/config.json`, use `--lang`/`NORMA_LANG` on the invocation, or in the full profile call `norma_init_project` with `locale` over MCP (it updates only `config.locale` and emits `notifications/tools/list_changed` if the client supports it; the tool is hidden from `tools/list` when a workspace already exists). `norma init --lang es` sets the language only when creating the workspace; it does not overwrite an existing `config.json`.
- **Example:** `norma init --lang es` creates Spanish templates; `norma review P-0001 --lang es` shows the card in Spanish even if the proposal is written in English. An invalid `locale` in `config.json` produces `config_invalida`.

The guide is available in [Spanish](guia.es.md) and [US English](guia.en-US.md). Architecture documents remain in Spanish during `v0.1`.

## 10. Single-repo and multi-repo workspaces

The unit of memory is the **workspace**: any folder containing `norma/config.json`. Norma locates it by walking up the directory tree from `--root`, `NORMA_ROOT`, or the current directory; the nearest match wins.

```text
my-product/                  # workspace: one canon, proposals, and ledger
├── AGENTS.md
├── norma/
│   ├── config.json
│   ├── ledger.jsonl
│   ├── proposals/
│   └── rules/
├── api/                     # child repo (may have its own .git)
└── web/                     # child repo
```

- **Single project:** run `norma init` at the repo root or ask for `norma_init_project` from chat. `norma/` is versioned with the project.
- **Parent folder with several repos:** initialize once in the parent folder (`cd acme && norma init`, or `norma init --root /path/acme`). Child repos share the memory and do not need their own `norma/`. A server started in `acme/api` walks up to `acme/norma/config.json`; if the client starts it outside the workspace, configure `--root /path/acme`.
- **Scope inside the workspace:** use `scope` and `tags` to distinguish areas or repos; for example `scope: [api]` or `scope: [store]`.
- **Isolation:** unrelated products must use separate workspaces. Do not initialize in a global folder that mixes different domains. To manage two workspaces from one client, configure two MCP entries with different `--root` paths.
- **Git:** `init` does not run `git init`. In a multi-repo workspace, `norma/` can be its own Git repository so memory is versioned and shared without coupling child repos. Do not hand-edit rules or the ledger: changes go through approved proposals.
- **Decisions and branches:** a single decision writer per workspace. The `.decision.lock` lock serializes decisions within one local workspace, not across branches or clones; the merge and recovery procedure is in section 11.

## 11. Governance, integrity, and security

- **Change cycle:** `propose`/`norma_propose_change` creates a `pending` proposal; `review`/`norma_review_proposal` shows the diff; a person approves or rejects; every decision is appended to the ledger and decided proposals are terminal (create a new proposal for another change).
- **Proposal kinds:** `create` creates a `v1` rule; `update` replaces the given body and metadata while preserving omitted fields and increments the version; `deprecate` marks the rule `deprecated` without deleting its content (it also increments the version).
- **Ledger:** `norma/ledger.jsonl` holds one JSON entry per decision with `seq`, action, proposal, rule, version, `rule_sha256`, the `prev_hash`/`hash` chain (SHA-256), person, and note. `check` verifies the chain, files, and consistency across rules, proposals, and ledger.
- **Drift:** hand-editing a rule outside an approved proposal causes drift and `check` detects it (`regla_alterada` or other codes). When an error appears, do not edit `ledger.jsonl` or force hashes: restore from Git or fix it with a proposal.
- **What `check` validates:** memory integrity (schemas, relations, ledger, drift and proposal↔decision consistency). It does not execute rules or verify that application code complies; adherence is measured in benchmarks and through review and tests. If a `.decision-pending.json` journal exists, `check` tries to recover it by roll-forward before verifying.
- **Decision integrity (v0.1.1):** `update`/`deprecate` proposals store `base_version` and `base_sha256`; if the rule changed before approval, the decision fails with `propuesta_desactualizada` without overwriting the already approved change. Decisions are serialized per workspace with the `norma/.decision.lock` lock and a `norma/.decision-pending.json` journal that completes (roll-forward) an interrupted decision on the next decision or on `norma check`; a busy lock returns `bloqueo_ocupado` without writing, and if the journal cannot be recovered `check` reports `decision_pendiente`. Both files are transient: do not version them.
- **Fail-closed reads:** if a rule or proposal cannot be read or parsed, `search`/`context`/`list`/`show` and decisions fail with `memoria_ilegible` listing the affected files; no partial results are returned and nothing is written. Fix or restore the files and run `norma check` again.
- **Team decisions and branches:** a single decision writer per workspace. The ledger is one chain; two branches approving in parallel conflict in `norma/ledger.jsonl` and proposals. The decision lock serializes decisions within one workspace, not across branches or clones. Do not hand-edit the ledger: if a merge conflicts, abort the merge, keep the branch already integrated, verify with `norma check`, and redo the other branch's decision as a new proposal (`propose` + `approve`) on the updated branch; it gets the next `seq` and the chain stays intact. Run `norma check` in CI on every PR.
- **Language warnings:** `norma_propose_change` and `norma_review_proposal` may return non-blocking `language_warnings` when authored text contains high-confidence technical signals (code blocks, paths, URLs, identifiers, or implementation jargon). They do not rewrite the proposal or change hashes; they help the person decide whether the text should speak more about the business.
- **Backups:** use Git to version the workspace. Do not store secrets or personal data in rules or proposals. MCP confirmation and the ledger are local integrity and governance safeguards, not cryptographic authentication against someone who controls the machine.
- **Privacy and network:** no Norma operation makes network requests; everything runs locally.

## 12. Artifact and release verification

**Current situation:** the [v0.1.0 release](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) is published (2027-01-01) by the `.github/workflows/release.yml` workflow (run 53174188464, green): it includes `norma-linux-x64` signed with keyless Sigstore, `norma-linux-x64.sigstore.json`, `norma-win-x64.exe` **unsigned and explicitly labeled `unsigned`**, `SHA256SUMS`, and `LICENSE`. F11 will add `.exe` signing through SignPath Foundation; M3 (user verification) is pending. Published release notes are in [Spanish](../release-notes/v0.1.0.es.md) and [US English](../release-notes/v0.1.0.en-US.md), and also as the release body on GitHub. The full signing, pipeline, and verification strategy is in [06 — Packaging, signing, and releases](../06-empaquetado-firma-y-releases.md) (sections 3.2, 3.3, and 4.3; in Spanish). The `v0.1.1` notes are prepared in the repository ([en-US](../release-notes/v0.1.1.en-US.md) · [ES](../release-notes/v0.1.1.es.md)); `v0.1.1` is local work not yet published and the last published release remains `v0.1.0`, to whose assets the verification commands in this section apply.

To verify a binary you build locally:

```bash
# Linux/WSL: build and run the official binary smoke test (CLI + MCP, es and en-US)
./scripts/build.sh
node scripts/smoke-sea.mjs dist/norma-linux-x64

# Windows (PowerShell): build with native Node 26.15.1 x64 and run the smoke test
npm run build:sea
node scripts\smoke-sea.mjs dist\norma-win-x64.exe
```

The smoke test runs the child process without Node on its `PATH` and checks `--version`, localized `--help`, `init`, proposal, review, approval, search, context, `check --json`, and the MCP flow in `es` and `en-US`. If you obtain a binary from an external source, compute its local hash (`sha256sum dist/norma-linux-x64` on Linux/WSL or `certutil -hashfile norma-win-x64.exe SHA256` on Windows) and compare it with the published value.

To verify the published `v0.1.0` release, download the assets into a clean folder and run from there:

```bash
# Linux/WSL: integrity against the checksum file
sha256sum -c SHA256SUMS --ignore-missing

# Linux/WSL: keyless Sigstore signature using the repository's real workflow identity
cosign verify-blob norma-linux-x64 \
  --bundle norma-linux-x64.sigstore.json \
  --certificate-identity-regexp 'https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com'
```

On Windows, compare `certutil -hashfile norma-win-x64.exe SHA256` with `SHA256SUMS`. The `v0.1.0` `.exe` is published **unsigned (`unsigned`)** and labeled as such: do not present it as signed; `signtool verify /pa /v norma-win-x64.exe` only applies when a release is signed by SignPath Foundation (F11). SmartScreen may show warnings. The `v0.1.0` release publishes `SHA256SUMS` and `norma-linux-x64.sigstore.json`; the commands above apply to the published assets. CUA Coder's technical verification in a clean folder returned 4/4 OK for `sha256sum -c` and `Verified OK` for `cosign verify-blob`; M3 remains pending user verification.

## 13. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| `node: command not found` when running `norma` | You are using the `dist/norma.cjs` bundle or development scripts without Node. Install/use the self-contained binary (`~/.local/bin/norma`) or Node 24+ for the bundle. |
| The binary does not start on another Linux machine | Check x64 architecture and permissions (`chmod +x`); macOS and arm64 are not supported in `v0.1`. |
| `sin_proyecto` / workspace not found | There is no `norma/config.json` walking up from the current directory. Run `norma init` at the root or pass `--root`/`NORMA_ROOT` to the folder containing `norma/config.json`. |
| `norma mcp` does not see the rules | Check the client's working directory or add `--root /path/to/workspace`; if the project was not initialized, call `norma_init_project`. |
| `sin_proyecto` in MCP tools | The server started without a workspace: call `norma_init_project` first (full profile only) or initialize with `norma init`. |
| `regla_no_encontrada` / `propuesta_no_encontrada` | Check the ID with `norma list --status all` or `norma review --status all`. |
| `propuesta_no_pendiente` | The proposal was already approved or rejected; decisions are terminal. Create a new proposal. |
| `confirmacion_requerida` over MCP | `confirm: true` is missing or the person did not confirm after seeing the summary and diff. Do not skip confirmation. |
| `revision_requerida` over MCP | The `review_token` is missing or no longer matches because the proposal or the rule changed. Call `norma_review_proposal` with `{"proposal_id":"P-0001"}` first, show the summary and diff, and repeat with the returned token. |
| `propuesta_desactualizada` | The rule changed since the proposal was created (`base_version`/`base_sha256` no longer match) or the old proposal has no base. Nothing was applied: review the current rule with `norma show` or `norma_get_rule`, create a new proposal with `norma propose` or `norma_propose_change` on the current version, and decide that one. |
| `bloqueo_ocupado` | Another process holds `norma/.decision.lock` in the same workspace. Nothing was written: wait for the other decision to finish and retry the same approval or rejection; a lock from a dead process is removed when stale. |
| `memoria_ilegible` | Some rules or proposals cannot be read or parsed; reads and decisions fail closed so they do not return partial results. Run `norma check` to see the files, fix or restore them from Git, and retry. |
| `decision_pendiente` in `check` | A `.decision-pending.json` journal could not be recovered (invalid journal or lock unavailable). No further changes were applied: inspect `norma/.decision-pending.json` and `norma/.decision.lock`, restore from Git if needed, and run `norma check` again; do not hand-edit the ledger. |
| `relacion_rota`, `relacion_autoreferencia`, `relacion_duplicada`, `relacion_invalida` | The target does not exist, you point to the rule itself, the type/target pair is repeated, or the type is not in the section 8 list. Fix the proposal. |
| `check` reports `regla_alterada`, `ledger_invalido`, or another error | Do not hand-edit files. Inspect the code and file reported by `check`, restore from Git if drift was accidental, or create a proposal to formalize the change. If it is a merge conflict in the ledger or proposals, abort the merge, keep the branch already integrated, and redo the other branch's decision as a new proposal on the updated branch (section 11). |
| `config_invalida` | `norma/config.json` has an unsupported `schema_version` or `locale`. Use `1` and `es` or `en-US`. |
| `search`/`context` do not return an existing rule | Search is lexical: try terms from the title, body, tags, or scope, check that the rule is active (`--include-deprecated` on `search` for deprecated rules), and make sure the query has lexical overlap. |
| Warning for an invalid `NORMA_LANG` | It is ignored and the search continues with `config.locale` or `es`; use `es` or `en-US`. |
| Usage error (code `2`) | Check `norma help <command>`; required flags and incompatible combinations are validated before touching the workspace. |
| `language_warnings` on a proposal | A non-blocking warning about possible technical terms; the person may approve, reject, or ask for a new proposal with business-oriented wording. |

## 14. Owner decision on the F9 gate

On 2027-01-01 the owner declared F9 covered. This document records explicitly that these checks were not executed and that the owner declared them covered; no human review is claimed:

1. **Human review of the `en-US` texts:** a person fluent in US English would review `README.en-US.md`, `docs/usuario/guia.en-US.md`, `docs/release-notes/v0.1.0.en-US.md`, `examples/demo/README.en-US.md`, and the English messages shown during manual tests. Not executed.
2. **Independent end-to-end walkthrough of the guide on WSL with the binary:** a person other than the author (or the user) would follow sections 3 through 6 and 12, confirm that the binary installs without Node, run the first-rule flow, try the demo, and verify the links. Not executed; this document only records automated checks and a temporary-copy test run.

Official phase status, evidence, and pending items are in [12 — Implementation RoadMap](../12-roadmap-implementacion.md) (in Spanish). Coverage of the F9 gate is an explicit owner decision; the `v0.1.0` release is published (Linux signed with Sigstore; Windows `unsigned`), `v0.1.1` is local work not yet published, M3 remains pending user verification, and F11/F12 are still pending.

## 15. More documentation and license

| Document | Content |
|---|---|
| [Main README (ES)](../../README.md) | Project overview in Spanish |
| [README (en-US)](../../README.en-US.md) | Project overview in US English |
| [Guía de usuario (ES)](guia.es.md) | Spanish user guide |
| [v0.1.1 release notes (ES)](../release-notes/v0.1.1.es.md) · [en-US](../release-notes/v0.1.1.en-US.md) | Integrity and MCP contract changes, limitations, and verification (source in the repository; `v0.1.1` is local work, not yet published) |
| [v0.1.0 release notes (ES)](../release-notes/v0.1.0.es.md) · [en-US](../release-notes/v0.1.0.en-US.md) | Highlights, artifacts, and verification (published in the `v0.1.0` release) |
| [03 — Data model and formats](../03-modelo-de-datos-y-formatos.md) | Rules, proposals, relations, ledger, and limits (in Spanish) |
| [04 — CLI and MCP contracts](../04-contratos-cli-y-mcp.md) | Commands, options, tools, profiles, and errors (in Spanish) |
| [05 — Governance and security](../05-gobernanza-y-seguridad.md) | Trust model, threats, and limits (in Spanish) |
| [06 — Packaging, signing, and releases](../06-empaquetado-firma-y-releases.md) | SEA build, Sigstore, SignPath, and verification (in Spanish) |
| [11 — Internationalization](../11-internacionalizacion.md) | Locales, catalogs, and stable contract (in Spanish) |
| [12 — Implementation RoadMap](../12-roadmap-implementacion.md) | Phases, milestones, gates, and status (in Spanish) |
| [Sample demo](../../examples/demo/README.en-US.md) | Workspace with ES/EN rules, relations, and proposals |

Norma is distributed under the [Apache License 2.0](../../LICENSE). You may use, modify, and redistribute the project under its terms.
