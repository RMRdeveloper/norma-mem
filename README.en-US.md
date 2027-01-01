# Norma

**Persistent business-logic memory for coding agents.**

[![CI](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >= 24](https://img.shields.io/badge/Node.js-%3E%3D24-339933)](package.json)
[![MCP stdio](https://img.shields.io/badge/interface-MCP%20stdio-111827)](docs/04-contratos-cli-y-mcp.md)

> **Status: technical alpha (`v0.1.1` local work; last published release: `v0.1.0`).** The core, CLI, MCP server, multi-repo support, and self-contained binaries are implemented and reviewed (F1–F8). Milestone M2 (alpha usable through chat) was validated on 2027-01-01: the owner delegated the demonstration to Research Desk, which verified remote CI green at `0347c05`, the Linux binary on WSL without Node, and the `.exe` on Windows without Node, with CLI and MCP smoke tests in `es` and `en-US`. Bilingual documentation, release notes, and the demo are complete in F9; the F9 gate is covered by an explicit owner decision (2027-01-01), without the human review of the `en-US` texts or the independent walkthrough of the guide having been executed. The `v0.1.0` release (F10) is published on [GitHub Releases](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0): Linux/WSL signed with keyless Sigstore and Windows `.exe` `unsigned`; M3 (user verification) is pending. Windows signing (F11) and benchmarks (F12) remain pending. `v0.1.1` brings together locally the P0 integrity fixes (proposal base, decision lock with journal, and fail-closed reads), the MCP contract alignment with `REG-MCP-001`, and the documentation; it has not been published or tagged yet, and M3 remains pending user verification. Not production-ready.
>
> **Language:** this is the US English README; [README.md](README.md) is the Spanish version. User guides: [English (en-US)](docs/usuario/guia.en-US.md) · [Spanish (ES)](docs/usuario/guia.es.md). Release notes: [v0.1.1 (en-US)](docs/release-notes/v0.1.1.en-US.md) · [ES](docs/release-notes/v0.1.1.es.md) (source in the repository; `v0.1.1` not yet published) · [v0.1.0 (en-US)](docs/release-notes/v0.1.0.en-US.md) · [ES](docs/release-notes/v0.1.0.es.md) (published).

## Table of contents

- [Why Norma](#why-norma)
- [What's included](#whats-included)
- [Architecture at a glance](#architecture-at-a-glance)
- [Quick start](#quick-start)
- [Using Norma through your LLM's MCP](#using-norma-through-your-llms-mcp)
- [Demo and user guide](#demo-and-user-guide)
- [Working with one project or several repos](#working-with-one-project-or-several-repos)
- [Data model and governance](#data-model-and-governance)
- [Relations between rules](#relations-between-rules)
- [Internationalization](#internationalization)
- [Release and artifact verification](#release-and-artifact-verification)
- [Development and quality](#development-and-quality)
- [Project status and RoadMap](#project-status-and-roadmap)
- [Documentation](#documentation)
- [Contributing and reporting issues](#contributing-and-reporting-issues)
- [License](#license)

## Why Norma

The rules that hold a product together — how you bill, who can approve a discount, when a return is accepted — tend to live scattered across chats, documents, and tacit knowledge. Coding agents write fast, but they lack a reliable, versioned source of truth for those decisions.

Norma turns business logic into a **readable canon versioned in Git** that people review and that agents consult before planning or coding. It is not a database or a cloud service: it is a file convention, a deterministic engine, and two adapters — MCP and CLI — over the same core.

Design principles:

- **Local-first:** everything runs on your machine; no account, no self-hosted server, and no mandatory operating cost.
- **MCP-first:** the person manages memory from their LLM's chat. The CLI offers the same operations for scripts, CI, and diagnostics.
- **Human governance:** agents propose; a person reviews the diff and confirms approval or rejection. Every decision is recorded.
- **Markdown + YAML + Git:** rules are read, reviewed, and versioned like any other document in the repository.
- **Deterministic and lightweight:** in-memory lexical search, no embeddings, no database, no LLM of its own, and no Electron/Chromium.
- **Bilingual by design:** interface, messages, and templates in `es` and `en-US`; search understands both languages without translating rules.

### When AGENTS.md + PR is enough and when Norma adds value

Norma is a governance and context layer on top of Git: it complements PR review, it does not replace it. **If your team is small, works in a single repository, already has a protected branch and CI, and your agents follow `AGENTS.md`**, an `AGENTS.md` plus a Markdown rules folder reviewed by PR may be enough: readable canon, `git diff`, history and human review with nothing else to install.

**Norma adds value when you also need:**

- an explicit proposal → diff review → approval or rejection lifecycle recorded in a hash-chained ledger and verified with `norma check`;
- per-rule versioning and typed relations (`depends_on`, `exception_to`, `supersedes`…);
- deterministic bilingual (`es`/`en-US`) search and context that return rules with their ID and version;
- one workspace with several repos sharing a canon;
- managing memory from chat over MCP (CLI as an alternative) and a ready-made protocol block for agents.

**What Norma does not do (v0.1):** it does not authenticate who approves —the MCP confirmation and `--by`/`approved_by` are declarations; for strong control use a protected branch, signed commits and `norma check` in CI—, it does not execute rules or verify that code complies (`check` validates memory), and it offers no RBAC/SSO or semantic search. See [07 — Strategy and competition](docs/07-estrategia-y-competencia.md).

## What's included

| Capability                                                                                                                                              | Status in `v0.1.1`                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canon in `norma/rules/*.md` with YAML frontmatter and per-rule version                                                                                  | Implemented                                                                                                                                                                                                                                        |
| `create`, `update`, and `deprecate` proposals with a diff before deciding                                                                               | Implemented                                                                                                                                                                                                                                        |
| Decision book `norma/ledger.jsonl` with a SHA-256 hash chain                                                                                            | Implemented                                                                                                                                                                                                                                        |
| End-to-end verification with `check`: schemas, relations, ledger, and drift                                                                             | Implemented                                                                                                                                                                                                                                        |
| Decision integrity: proposal base `base_version`/`base_sha256`, `.decision.lock` lock, roll-forward journal, and fail-closed reads (`memoria_ilegible`) | Implemented in `v0.1.1` (local work)                                                                                                                                                                                                               |
| MCP contract aligned with `REG-MCP-001`: `norma_*` tools, strict schemas, `review_token` gate, and actionable errors                                    | Implemented in `v0.1.1` (local work); weak-model evaluation still pending in F12                                                                                                                                                                   |
| Typed relations between rules: `depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to`                                           | Implemented                                                                                                                                                                                                                                        |
| Bilingual lexical search (`es` / `en-US`) and plan-ready context                                                                                        | Implemented                                                                                                                                                                                                                                        |
| Single-repo workspace or multi-repo parent folder with upward detection                                                                                 | Implemented                                                                                                                                                                                                                                        |
| MCP server over `stdio` with 11 tools and 3 permission profiles                                                                                         | Implemented                                                                                                                                                                                                                                        |
| Complete CLI with human and JSON output, exit codes, and i18n                                                                                           | Implemented                                                                                                                                                                                                                                        |
| Typed catalogs in `es` and `en-US`; locale independent of data                                                                                          | Implemented                                                                                                                                                                                                                                        |
| Node SEA binaries for Linux x64 and Windows x64                                                                                                         | Implemented; published in `v0.1.0` (Linux signed with Sigstore; Windows `unsigned`)                                                                                                                                                                |
| CI in GitHub Actions with quality gate and binary smoke tests                                                                                           | Configured                                                                                                                                                                                                                                         |
| Bilingual README, user guide, and release notes; sample workspace                                                                                       | Completed in F9; gate covered by owner decision (2027-01-01); human review of `en-US` and independent walkthrough not executed                                                                                                                     |
| Sigstore/SignPath signing, public release, and benchmark                                                                                                | F10 complete: [`v0.1.0` published](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) on 2027-01-01 (M3 pending user verification); `v0.1.1` prepared locally and not yet published; Windows signing (F11) and benchmark (F12) pending |

## Architecture at a glance

```mermaid
flowchart LR
    P["Person + LLM"] -->|"MCP stdio"| M["MCP adapter"]
    A["Coding agents"] -->|"MCP or CLI"| C["CLI adapter"]
    M --> N["Norma core"]
    C --> N
    N --> R["norma/rules/*.md"]
    N --> Q["norma/proposals/*.md"]
    N --> L["norma/ledger.jsonl"]
```

The **core** covers domain rules, validation, search, governance, and verification. The MCP and CLI adapters are thin: they translate the conversation or arguments into use cases and present the result in the active language. Storage is the file system; Git acts as history and distribution mechanism.

More detail: [02 — System architecture](docs/02-arquitectura-de-sistema.md) and [10 — Code design patterns](docs/10-patrones-diseno-codigo.md) (in Spanish).

## Quick start

### Requirements

- **Node.js 24 or later** for development, tests, and running the bundle.
- **Node.js 26.15.1 LTS** to build SEA binaries with `--build-sea` (or `scripts/build.sh` on Linux x64, which downloads that version into `.cache/`).
- **Linux x64 / WSL (Ubuntu 24.04)** or **Windows x64**. macOS is not supported in `v0.1`.

> The [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) release is published on GitHub Releases (Linux/WSL signed with keyless Sigstore; Windows `.exe` `unsigned`). You can also build the binary from source; it runs without Node on the `PATH`.

### Build, install, and verify (WSL/Linux)

```bash
git clone https://github.com/RMRdeveloper/norma-mem.git
cd norma-mem
npm ci
npm run check

# Linux / WSL x64: downloads Node 26.15.1 if missing and builds dist/norma-linux-x64
./scripts/build.sh

# Official binary smoke test (CLI and MCP in es and en-US, without Node on the child PATH)
node scripts/smoke-sea.mjs dist/norma-linux-x64

# Local install on the user's PATH
install -m 755 dist/norma-linux-x64 ~/.local/bin/norma
export PATH="$HOME/.local/bin:$PATH"
norma --version
```

If you already have Node 26.15.1 active (Linux or Windows), you can build with `npm run build:sea`. On Windows (PowerShell):

```powershell
npm ci
npm run build:sea
node scripts\smoke-sea.mjs dist\norma-win-x64.exe
.\dist\norma-win-x64.exe --version
```

Artifacts land in `dist/norma-linux-x64` or `dist/norma-win-x64.exe`. The binary bundles the runtime and requires no Node on the `PATH`. The full installation, chat, and demo walkthrough is in the [English user guide (en-US)](docs/usuario/guia.en-US.md) and the [Spanish guide (ES)](docs/usuario/guia.es.md).

### First CLI flow

Create a working directory and run:

```bash
norma init --lang en-US

norma propose --kind create \
  --id REG-DISC-001 \
  --title "Maximum discount per order" \
  --owner Sales \
  --tags discounts --scope store \
  --body "The maximum manual discount per order is 15% of the subtotal. Higher discounts require approval from commercial management."

norma review P-0001
norma approve P-0001 --by "Ana Perez"
norma search "maximum discount"
norma context "how to calculate discounts"
norma check
```

`norma init` creates `norma/` and adds a protocol block to `AGENTS.md` at the workspace root. It is idempotent: running it again does not overwrite rules or duplicate the block. Approval applies the rule, appends the ledger entry, and updates the proposal; until then the proposal does not modify the canon. For a Spanish interface, run `norma init --lang es` and use `--lang es` on any command; rules keep their original language.

## Using Norma through your LLM's MCP

Norma's primary workflow is talking to your LLM. The MCP server runs over `stdio` and exposes query, proposal, review, decision, and verification operations.

**Choose the profile according to who controls the session:** autonomous code agents must be configured with `norma mcp --no-approve` (read and propose) or `norma mcp --read-only` (read only). The full `norma mcp` profile (the default, with approval and rejection) is only for the person's management chat, where they review the summary and the diff and confirm explicitly. Approval is weak: `confirm: true` is a protocol safeguard and not cryptographic proof of identity; the person confirms in their chat, and a code agent must not have decision capability on its own initiative. Profile restrictions are only effective if that session does not also have the full server configured.

### Sample configuration

**Code agents (restricted profile required):**

OpenCode (`opencode.json`):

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

If the agent only queries and verifies, replace `--no-approve` with `--read-only`. Both profiles hide approve, reject, and initialize.

Claude Code, from the workspace root:

```bash
claude mcp add norma -- norma mcp --no-approve
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.norma]
command = "norma"
args = ["mcp", "--no-approve"]
```

**The person's management chat (full profile, only in that session):** configure `norma mcp` only in the person's interactive management session; do not add it to code-agent configuration. For example, in OpenCode `"command": ["norma", "mcp"]`, in Claude Code `claude mcp add norma-gestion -- norma mcp`, and in Codex `args = ["mcp"]` in a profile dedicated to that session.

If the client launches the server outside the workspace, pass `--root "<workspace-path>"` (or set `NORMA_ROOT`) at the end of the chosen profile arguments. If `norma` is not on the `PATH`, use the absolute path to the binary (on Windows, the path to the `.exe`). Check the examples against the installed version of each client.

### Tool profiles

| Invocation               |                                                                         Tools | Intended use                                                                     |
| ------------------------ | ----------------------------------------------------------------------------: | -------------------------------------------------------------------------------- |
| `norma mcp`              | 10 in an initialized workspace; only `norma_init_project` without a workspace | Full profile: only the person's management chat, including decisions             |
| `norma mcp --no-approve` |                                                                             8 | Code agents: read and propose, without approving, rejecting, or initializing     |
| `norma mcp --read-only`  |                                                                             7 | Agents or read-only queries: consult and verify without writing to the workspace |

There are 11 tools in total, but `norma_init_project` only appears in `tools/list` when no workspace exists yet in the full profile and is hidden afterward. In an initialized workspace, the deterministic `tools/list` order is:

| Tool                     | Purpose                                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `norma_context`          | Return active rules relevant to a task, in Markdown                                                                   |
| `norma_search_rules`     | Search rules by text with deterministic lexical ranking                                                               |
| `norma_get_rule`         | Read a rule by its `rule_id`                                                                                          |
| `norma_list_rules`       | List rules by status                                                                                                  |
| `norma_propose_change`   | Create a `create`, `update`, or `deprecate` proposal; supports `relations` and returns non-blocking language warnings |
| `norma_review_proposal`  | Review a proposal with its current body, diff, next steps, and `review_token`                                         |
| `norma_list_proposals`   | List proposals; supports all or pending only                                                                          |
| `norma_approve_proposal` | Approve a proposal; requires `confirm: true`, a current `review_token`, and the person's name                         |
| `norma_reject_proposal`  | Reject a proposal with a reason; requires `confirm: true`, a current `review_token`, and the person's name            |
| `norma_check`            | Verify integrity, relations, ledger, and drift                                                                        |

`norma_init_project` initializes `norma/` and the `AGENTS.md` block in a single project or in the parent folder of a multi-repo workspace; if a workspace already exists and it is invoked in the full profile, it is idempotent and with `locale` updates only `config.locale`.

### Approval flow

1. The agent queries with `norma_context` or `norma_search_rules`. If no applicable rule exists, it must not invent one.
2. For a change, it calls `norma_propose_change`. The proposal becomes `pending` and the canon does not change.
3. `norma_review_proposal` returns the current state, the diff, non-blocking language warnings, next steps, and the `review_token` bound to the proposal and the current version of its rule.
4. The LLM presents the summary and the diff to the person and asks for explicit confirmation.
5. Only after that confirmation, the person gives their name and the LLM calls `norma_approve_proposal` or `norma_reject_proposal` with `confirm: true`, the current `review_token`, and that name. If the prior review is missing or the token no longer matches because the proposal or the rule changed, the server returns `revision_requerida` without writing; review again, show the summary and the diff, and repeat with the new token.
6. Approval writes the rule atomically, appends the decision to the ledger, and updates the proposal. Rejection does not modify the rule.
7. `norma_check` verifies the resulting integrity.

Confirmation is a protocol and profile safeguard, not a cryptographic signature: `confirm: true` does not prove the person's identity. The `review_token` proves that this specific version was reviewed, but trust depends on the person confirming in their chat. The ledger detects later tampering, but it does not protect against an attacker who controls the whole machine. Do not store secrets in rules or proposals.

### Sample conversation

Without typing terminal commands, in a workspace already open in the person's management chat:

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
     Proposal P-0001 (create REG-DISC-001 — "Maximum discount per order"):
     the maximum manual discount is 15% of the subtotal; higher discounts
     require approval from commercial management. Shall I approve it? Under what name?

Person: Yes, approve it as Ana Perez.

LLM: [norma_approve_proposal {proposal_id: "P-0001", approved_by: "Ana Perez",
                             review_token: "<review_token>", confirm: true}]
     Approved. REG-DISC-001 is active at v1 and recorded in the ledger (seq 1).

Person: Propose raising the limit to 25% only for January campaigns.

LLM: [norma_propose_change kind=update rule_id=REG-DISC-001 ...]
     I created proposal P-0002. Would you like to see the diff?

Person: Yes, show me the diff and then reject it: it lacks commercial management approval.

LLM: [norma_review_proposal P-0002] -> (shows the diff and asks for confirmation)
     [norma_reject_proposal {proposal_id: "P-0002", rejected_by: "Ana Perez",
                             review_token: "<review_token>", confirm: true,
                             reason: "Missing commercial management approval"}]
     Rejected and recorded in the ledger. The current rule did not change.

Person: Verify the memory.

LLM: [norma_check]
     No errors or warnings. 1 active rule, 2 proposals, 2 ledger entries.
```

The person only chats and confirms; the LLM chooses and runs the tools. The flow is identical in `es` (a Spanish sample conversation is in the [Spanish user guide](docs/usuario/guia.es.md)) and the complete tool contract is in [04 — CLI and MCP contracts](docs/04-contratos-cli-y-mcp.md) (in Spanish).

## Demo and user guide

- **User guide (en-US):** [docs/usuario/guia.en-US.md](docs/usuario/guia.en-US.md) · **Guía de usuario (ES):** [docs/usuario/guia.es.md](docs/usuario/guia.es.md). They cover WSL installation, the first flow, MCP client configuration, a sample conversation, CLI reference, relations, multi-repo, language, artifact verification, and troubleshooting.
- **Release notes:** [v0.1.1 (en-US)](docs/release-notes/v0.1.1.en-US.md) · [ES](docs/release-notes/v0.1.1.es.md) (source in the repository; `v0.1.1` is local work and not yet published). **Published in the [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) release:** [v0.1.0 (en-US)](docs/release-notes/v0.1.0.en-US.md) · [v0.1.0 (ES)](docs/release-notes/v0.1.0.es.md).
- **Sample workspace:** [`examples/demo/`](examples/demo/README.en-US.md) (in Spanish: [README.md](examples/demo/README.md)). It is a real Norma workspace outside any product `norma/` directory, with 7 active rules in Spanish and English, 5 relation types, one rule at v2, 12 proposals (3 pending), and 9 ledger entries. All data is fictional.

To try the demo without changing the repository:

```bash
cp -R examples/demo /tmp/norma-demo
cd /tmp/norma-demo
norma check
norma review                 # lists pending P-0010, P-0011, and P-0012
norma review P-0010          # update diff for REG-PRE-001
norma approve P-0010 --by "Your Name"
norma check
```

The pending proposals are `P-0010` (update `REG-PRE-001` from 15% to 20%), `P-0011` (create `REG-FAC-003` in English with relations), and `P-0012` (deprecate `REG-PRE-002`). The demo is not placed inside `norma/` so it does not mix with the repository's local memory.

## Working with one project or several repos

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

- **Single project:** initialize at the repo root. `norma/` is versioned with the project.
- **Parent folder with several repos:** initialize once in the parent folder. Child repos share the memory and do not need their own `norma/`. A server or command started from `api/` walks up to `acme/norma/config.json`; if the client launches the server outside the workspace, add `--root /path/to/acme` to its configuration.
- **Isolation:** unrelated products must use separate workspaces. Do not initialize in a global folder that mixes different domains. To manage two workspaces from one client, configure two MCP entries with different `--root` paths.
- **Scope inside the workspace:** use `scope` and `tags` to distinguish areas or repos; for example, `scope: [api]`.
- **Git:** `init` does not run `git init`. In a multi-repo workspace, `norma/` can be its own repository to version and share memory without coupling child repos.

## Data model and governance

### Generated structure

```text
<workspace>/
├── AGENTS.md                # protocol for agents; block managed by Norma
└── norma/
    ├── config.json          # schema_version and optional locale
    ├── README.md            # short usage guide
    ├── ledger.jsonl         # approved and rejected decisions
    ├── proposals/           # P-0001.md, P-0002.md, ...
    └── rules/               # REG-*.md
```

### Rules

A rule is Markdown with YAML frontmatter. Main fields: `id`, `title`, `status`, `version`, `owner`, `tags`, `scope`, optional `relations`, `updated_at`, `approved_by`, and optional `source`.

```markdown
---
id: REG-FAC-001
title: Monthly invoicing
status: active
version: 1
owner: Finance
tags: [invoicing]
scope: [billing]
updated_at: "2027-01-01"
approved_by: "Ana Perez"
---

Invoices are issued on the last business day of each month.
```

- Active rules are the source of truth for `search` and `context`.
- `deprecated` rules are kept for audit and can still be viewed with `show`.
- Hand-editing a rule outside the proposal flow causes **drift**: `check` detects it.
- `relations` links existing rules; see [Relations between rules](#relations-between-rules).

### Proposals and ledger

- A proposal is a file `norma/proposals/P-XXXX.md` with status `pending`, `approved`, or `rejected`.
- `create` creates a `v1` rule; `update` replaces the given body and metadata while preserving omitted fields and increments the version; `deprecate` marks the rule `deprecated` without deleting its content.
- `norma/ledger.jsonl` contains one JSON entry per decision, with `seq`, action, proposal, rule, version, rule hash, and the `prev_hash`/`hash` chain (SHA-256). `check` verifies the chain, the files, and consistency across rules, proposals, and ledger.
- Decisions are terminal: a decided proposal is not reopened; create a new proposal instead.
- `update`/`deprecate` proposals store `base_version` and `base_sha256` of the rule; if the rule changed before approval, the decision fails with `propuesta_desactualizada` without overwriting the already approved change.
- Decisions are serialized per workspace with a file lock (`norma/.decision.lock`) and a roll-forward journal (`norma/.decision-pending.json`): an interrupted decision is completed by the next decision or by `norma check`; a busy lock returns `bloqueo_ocupado`, and both files are transient (do not version them).
- If a rule or proposal cannot be read or parsed, `search`/`context`/`list`/`show` and decisions fail closed with `memoria_ilegible` and the affected files instead of silently omitting it.

**What `check` validates (and what it does not):** it verifies memory integrity —configuration, rule and proposal schemas, relations, ledger chain, rule drift and proposal/decision consistency. It does not execute rules or check that your application code complies with them: agent adherence is evaluated in benchmarks and through the project's code review and tests.

### Team decisions and branches (v0.1)

A workspace has **a single decision writer**. The ledger is one chain: if two branches create or approve proposals in parallel, both allocate the same proposal number and `seq` and will conflict when merged. The `.decision.lock` lock in `v0.1.1` serializes decisions within a single workspace, but not across branches or clones. Until a branch-friendly ledger exists (v0.2):

- approve on `main`, or integrate your branch before deciding; if two branches have pending decisions, integrate one and re-propose and decide the other on top of the updated branch;
- if a merge conflicts in `norma/ledger.jsonl` or `norma/proposals/`, do not hand-edit the ledger or force hashes: abort the merge, keep the version from the branch already integrated, run `norma check`, and redo the other branch's decision as a new proposal (`propose` + `approve`) on top of the updated branch; it gets the next `seq` and leaves the chain intact;
- run `norma check` in CI on every PR.

The complete contract for formats, limits, invariants, and `check` codes is in [03 — Data model and formats](docs/03-modelo-de-datos-y-formatos.md) (in Spanish).

## Relations between rules

Relations are typed directed edges declared in the `relations` frontmatter of the source rule. They are validated when proposed and approved, exposed in `show`/`get` and JSON output, and form the basis for a future graph. In `v0.1` there are no graph queries or neighbor traversal.

| Type           | Meaning                                     | Example                                                                   |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------------- |
| `depends_on`   | A requires or presupposes B                 | A credit note depends on the invoicing rule.                              |
| `exception_to` | A is an exception to B                      | The reduced sale-period deadline is an exception to the general deadline. |
| `supersedes`   | A replaces B (usually B is deprecated)      | A new returns policy replaces the previous one.                           |
| `refines`      | A specifies or details B                    | The special campaign discount details the general cap.                    |
| `part_of`      | A is part of a document or framework B      | Invoice issuance is part of the billing policy.                           |
| `related_to`   | General relation, without formal dependency | A credit note relates to the returns policy.                              |

With the CLI, declare it with `--relation <type>:<target>` (repeatable) when proposing or updating:

```bash
norma propose --kind create --id REG-DEV-002 \
  --title "Reduced deadline during sales" --owner "Customer Care" \
  --tags returns,sales --scope store \
  --relation exception_to:REG-DEV-001 \
  --body "During sales, the return deadline is 15 calendar days with the original receipt."
```

Over MCP, `norma_propose_change` accepts `relations: [{ "type": "depends_on", "target": "REG-FAC-001" }]`. Validation rules:

- `target` must exist in the workspace (active or deprecated); self-references, duplicate `(type, target)` pairs, types outside the vocabulary, and more than 30 relations per rule are not allowed.
- On `update`, providing one or more `--relation` flags replaces the list; omitting them keeps it; `--clear-relations` leaves it empty (incompatible with `--relation`).
- Linking to a `deprecated` rule is valid (for example `supersedes`), but `check` emits the `relacion_con_deprecada` warning.

The demo [`examples/demo/`](examples/demo/README.en-US.md) declares `exception_to`, `part_of`, `depends_on`, `related_to`, and `refines` across Spanish and English rules. Format details are in [03 — Data model and formats](docs/03-modelo-de-datos-y-formatos.md), section 2.2.1 (in Spanish).

## Internationalization

- **Locales in `v0.1`:** `es` (Spanish, default) and `en-US` (US English).
- **Precedence:** `--lang` > `NORMA_LANG` > `config.locale` > `es`.
- **What is localized:** CLI help and messages, errors, MCP descriptions and instructions, `AGENTS.md` and `norma/README.md` templates, human-readable output, README, user guide, and release notes.
- **What does not change:** commands, flags, tool names, JSON/frontmatter keys, enum values, relation types, error/issue codes, IDs, hashes, and ledger fields.
- **Rules:** a rule body is returned as-is in its original language. Lexical search supports queries and documents in `es` and `en-US`, with language-specific stopwords and plural reduction; it does not translate rules or use a model. You can mix rules in both languages in one workspace.
- **Lexical search: limits and synonyms via `tags`:** it does not understand synonyms and does not translate queries across languages. To make a query with different words find the rule, add those synonyms to `tags` (for example `--tags descuentos,rebajas,promociones`; to cover a query in the other language too, include the term in that language, e.g. `discounts`). `tags` carry weight in search and act as aliases. A query with no match returns `not_found: true` with the reminder not to invent rules: rephrase, check `tags`/`scope`, ask the user or create a proposal.
- **Changing language:** edit `locale` in `norma/config.json`, use `--lang`/`NORMA_LANG`, or in the full profile call `norma_init_project` with `locale` over MCP (the tool is hidden from `tools/list` when a workspace already exists). The change does not modify rules, proposals, ledger, or hashes. `norma init --lang es` sets the language only when creating the workspace; it does not overwrite an existing `config.json`.

Guides: [English (en-US)](docs/usuario/guia.en-US.md) · [Spanish](docs/usuario/guia.es.md). Technical detail: [11 — Internationalization](docs/11-internacionalizacion.md) (in Spanish). The F9 gate was covered by an explicit owner decision (2027-01-01); human review of the `en-US` texts and the independent walkthrough of the guide were not executed.

## Release and artifact verification

**The [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) release is published** (2027-01-01) with 5 assets: `norma-linux-x64` (Linux/WSL x64, signed with keyless Sigstore), `norma-linux-x64.sigstore.json`, `norma-win-x64.exe` (Windows x64, **unsigned and labeled `unsigned`**), `SHA256SUMS`, and `LICENSE`. The `.github/workflows/release.yml` workflow ran on tag `v0.1.0` (run [53174188464](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174188464), green) and CI on `main` passed in [53174181771](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174181771). M3 remains pending user verification; F11 (Windows signing through SignPath Foundation) and F12 (benchmarks) are still pending. To build and verify your own binary locally:

```bash
./scripts/build.sh
node scripts/smoke-sea.mjs dist/norma-linux-x64
sha256sum dist/norma-linux-x64
```

To verify the downloaded `v0.1.0` assets (Linux/WSL with keyless Sigstore and `SHA256SUMS`; Windows `.exe` `unsigned`), use a clean folder. F11 will add Windows signing through SignPath Foundation:

```bash
# Linux/WSL: integrity against SHA256SUMS
sha256sum -c SHA256SUMS --ignore-missing

# Linux/WSL: keyless Sigstore signature using the repository's real workflow identity
cosign verify-blob norma-linux-x64 \
  --bundle norma-linux-x64.sigstore.json \
  --certificate-identity-regexp 'https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com'
```

On Windows: `certutil -hashfile norma-win-x64.exe SHA256` and compare with `SHA256SUMS`. The `v0.1.0` `.exe` was published **unsigned** and labeled as such: do not present it as signed; `signtool verify /pa /v norma-win-x64.exe` only applies when a release is signed by SignPath Foundation (F11). SmartScreen may show warnings.

Signing and verification documentation: [06 — Packaging, signing, and releases](docs/06-empaquetado-firma-y-releases.md) (sections 3.2, 3.3, and 4.3; in Spanish). What's new and release artifacts published in [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0); bilingual source: [v0.1.0 release notes (en-US)](docs/release-notes/v0.1.0.en-US.md) · [ES](docs/release-notes/v0.1.0.es.md). Step-by-step procedure in the guide: [Artifact and release verification (en-US)](docs/usuario/guia.en-US.md#12-artifact-and-release-verification).

The bilingual `v0.1.1` notes are in the repository ([en-US](docs/release-notes/v0.1.1.en-US.md) · [ES](docs/release-notes/v0.1.1.es.md)); `v0.1.1` is the local version in preparation and the last published release remains `v0.1.0`, whose assets and commands are described in this section.

## Development and quality

### Main scripts

| Script                            | What it does                                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                   | Quality gate: `typecheck`, `oxlint --deny-warnings`, `oxfmt --check`, bundle, and tests                                      |
| `npm test`                        | Builds the bundle and runs the suite with `node:test`                                                                        |
| `npm run typecheck`               | Strict TypeScript check (`tsc --noEmit`)                                                                                     |
| `npm run lint`                    | Strict lint with `oxlint`                                                                                                    |
| `npm run format` / `format:check` | Format or check with `oxfmt`                                                                                                 |
| `npm run bundle`                  | Generates `dist/norma.cjs` with esbuild                                                                                      |
| `npm run build:sea`               | Builds the host platform's SEA binary (Node 26+)                                                                             |
| `npm run changeset`               | Creates a changeset for the next release; `npm run changeset -- --empty` if no version bump is needed                        |
| `npm run version`                 | Consumes changesets and updates `package.json`, `package-lock.json`, `CHANGELOG.md`, and version constants in code and tests |
| `npm run release:tag`             | Creates the local `vX.Y.Z` tag with `changeset publish` (private package: no npm publish and no push)                        |

The suite covers domain, formats, workspace, search, ledger, governance, CLI and MCP contracts, `stdio` protocol, multi-repo, induced integrity, internationalization, and architecture. CI runs the quality gate on Ubuntu and Windows, builds SEA binaries for both platforms, and runs their smoke tests.

### Code organization

```text
src/
├── core/       # pure domain and use cases; only I/O gate: config.ts and store.ts
├── cli/        # CLI adapter and commands
├── mcp/        # MCP adapter, declarative tool registry, and schemas
├── i18n/       # typed es/en-US catalogs and formatters
├── main.ts     # CLI/MCP entry dispatch
└── mcp.ts      # MCP server entry
scripts/        # SEA build, binary smoke tests, and version synchronization
examples/demo/  # sample workspace with ES/EN rules, relations, and proposals
test/           # unit, contract, integration, and integrity tests
docs/           # architecture, contracts, governance, user guide, release notes, and RoadMap
```

Conventions: strict TypeScript; functional core with thin adapters; `Result<T, NormaError>` for expected errors; validated constructors; discriminated unions; injected clock and ID dependencies; Conventional Commits; no `any`, `enum`, or `namespace`. Contributions must keep `npm run check` green.

## Project status and RoadMap

| Phase                 | Scope                                                                                                | Status                                                                                                                                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1–F4                 | Tooling and i18n, domain and workspace, search/context/ledger, governance and `check`                | Completed and reviewed                                                                                                                                                                                                                                              |
| F5–F6                 | CLI adapter and MCP-first server with profiles and human confirmation                                | Completed and reviewed                                                                                                                                                                                                                                              |
| F7–F8                 | Contract, integrity, multi-repo, and Linux/Windows SEA binaries                                      | Completed and reviewed                                                                                                                                                                                                                                              |
| M2                    | Alpha usable through chat review                                                                     | **Validated on 2027-01-01** through a demonstration delegated to Research Desk: remote CI green at `0347c05`, Linux binary on WSL without Node, `.exe` on Windows without Node, and CLI/MCP smoke tests in `es` and `en-US`                                         |
| F9                    | Bilingual user documentation, guide, release notes, and demo                                         | **Completed; gate covered by explicit owner decision (2027-01-01)**; human review of `en-US` and independent walkthrough of the guide not executed                                                                                                                  |
| F10                   | `v0.1.0` Linux release with Sigstore and `SHA256SUMS`                                                | **Complete; [`v0.1.0` published](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) on 2027-01-01** (run `53174188464` and CI `53174181771` green; 5 assets; checksums and Sigstore signature verified in a clean folder); M3 pending user verification |
| `v0.1.1` (local work) | P0 integrity (base, lock/journal, fail-closed reads), MCP `REG-MCP-001` alignment, and documentation | **Prepared locally; not yet published** (versioned with Changesets; M3 pending user verification; F11/F12 pending)                                                                                                                                                  |
| F11                   | Windows `.exe` signing with SignPath Foundation                                                      | Pending                                                                                                                                                                                                                                                             |
| F12                   | Benchmarks, evaluations, and MCP-first fluency test                                                  | Pending (operating plan in document 13; executed with DSH + MCP and a simulated user, ADR-022)                                                                                                                                                                      |

The official plan, including tasks, gates, milestones, and evidence, is [12 — Implementation RoadMap](docs/12-roadmap-implementacion.md) (in Spanish). Acceptance criteria are in [08 — Validation and acceptance criteria](docs/08-roadmap-y-validacion.md) (in Spanish).

## Documentation

| Document                                                                                                   | Content                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [01 — Vision and scope](docs/01-vision-y-alcance.md)                                                       | Problem, value proposition, principles, and non-goals                                                                                   |
| [02 — System architecture](docs/02-arquitectura-de-sistema.md)                                             | Components, flows, workspace, and deployment                                                                                            |
| [03 — Data model and formats](docs/03-modelo-de-datos-y-formatos.md)                                       | Rules, proposals, relations, ledger, and limits                                                                                         |
| [04 — CLI and MCP contracts](docs/04-contratos-cli-y-mcp.md)                                               | Commands, options, 11 tools, profiles, and errors                                                                                       |
| [05 — Governance and security](docs/05-gobernanza-y-seguridad.md)                                          | Trust model, threats, and limits                                                                                                        |
| [06 — Packaging, signing, and releases](docs/06-empaquetado-firma-y-releases.md)                           | SEA, CI/CD, Sigstore, SignPath, artifact verification, and Changesets versioning                                                        |
| [07 — Strategy and competition](docs/07-estrategia-y-competencia.md)                                       | Positioning and differentiators                                                                                                         |
| [08 — Validation and acceptance criteria](docs/08-roadmap-y-validacion.md)                                 | Criteria, thresholds, and benchmark                                                                                                     |
| [09 — Decision record (ADR)](docs/09-registro-de-decisiones-adr.md)                                        | Architecture and product decisions                                                                                                      |
| [10 — Code design patterns](docs/10-patrones-diseno-codigo.md)                                             | Layers, conventions, tests, and checklist                                                                                               |
| [11 — Internationalization](docs/11-internacionalizacion.md)                                               | Locales, catalogs, stable contract, and bilingual search                                                                                |
| [12 — Implementation RoadMap](docs/12-roadmap-implementacion.md)                                           | Phases F0–F12, milestones, gates, and progress board                                                                                    |
| [13 — Benchmarks and evaluations](docs/13-benchmarks-y-evaluaciones.md)                                    | Benchmark and model-evaluation protocol, reproducible evidence (DSH + MCP, simulated user; in Spanish)                                  |
| [User guide (en-US)](docs/usuario/guia.en-US.md) · [ES](docs/usuario/guia.es.md)                           | WSL installation, MCP chat use, CLI reference, demo, and verification                                                                   |
| [v0.1.1 release notes (en-US)](docs/release-notes/v0.1.1.en-US.md) · [ES](docs/release-notes/v0.1.1.es.md) | Integrity and MCP contract changes, limitations, and verification (source in the repository; `v0.1.1` is local work, not yet published) |
| [v0.1.0 release notes (en-US)](docs/release-notes/v0.1.0.en-US.md) · [ES](docs/release-notes/v0.1.0.es.md) | Highlights, release artifacts, verification, and limitations (published in the `v0.1.0` release)                                        |
| [CHANGELOG.md](CHANGELOG.md)                                                                               | Version history generated by Changesets from changesets                                                                                 |
| [Sample demo](examples/demo/README.en-US.md) · [ES](examples/demo/README.md)                               | Workspace for trying ES/EN rules, relations, proposals, and ledger                                                                      |

Architecture documentation is in Spanish during `v0.1`. User documentation exists in `es` and `en-US`; the F9 gate was covered by an explicit owner decision (2027-01-01) without the human review of the `en-US` texts or the independent walkthrough of the guide being executed.

## Contributing and reporting issues

Contributions are welcome through issues and pull requests. Before opening a change:

1. Keep the scope aligned with the RoadMap or discuss a scope proposal first.
2. Run `npm run check` and add tests for affected invariants, errors, and contracts.
3. Use Conventional Commits and do not include secrets, personal data, local paths, or generated artifacts.
4. Add a changeset with `npm run changeset` when the change should appear in the next version; the procedure is in [06 — §4.4](docs/06-empaquetado-firma-y-releases.md#44-versionado-con-changesets).
5. If you change a format or contract, update the corresponding document in the same change.

For vulnerabilities, use GitHub's private vulnerability reporting on this repository instead of opening a public issue. Do not publish exploitable data in issues.

## License

Norma is distributed under the [Apache License 2.0](LICENSE). You may use, modify, and redistribute the project under its terms.
