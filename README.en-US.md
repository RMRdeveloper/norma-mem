# Norma

**Persistent business-logic memory for coding agents.**

[![Release](https://img.shields.io/github/v/release/RMRdeveloper/norma-mem?label=release)](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0)
[![CI main](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >=24 (dev)](https://img.shields.io/badge/Node.js-%3E%3D24%20%28dev%29-339933)](package.json)

> **Status:** technical alpha; not ready for production.<br>
> **Latest published release:** `v0.1.0` — Linux x64 signed with keyless Sigstore; Windows x64 `unsigned`.<br>
> **Links:** [v0.1.0 release](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) · [Limits and security](#5-limits-and-security)

**Language:** English (en-US) · [Español (ES)](README.md)

## 1. What Norma is and who it is for

Norma is a local business-logic memory versioned in Git for teams that use coding agents: rules live as Markdown with YAML frontmatter in `norma/rules/`, changes go through proposals reviewed and decided by a person, and every decision is recorded in a ledger with a SHA-256 hash chain. The CLI and the MCP server over `stdio` share the same deterministic core; it requires no account, server, or network at runtime.

- **Auditable human governance:** agents propose; a person reviews the diff, approves or rejects, and every decision is recorded in `norma/ledger.jsonl`.
- **Deterministic context by rule and version:** `context`, `search`, and `get` return rules with their ID and version; by default, `context` and `search` operate on active rules and process queries in `es` and `en-US`, without embeddings or generative models.
- **Verifiable integrity:** `check` validates schemas, typed relations, proposals, the ledger chain, and rule drift after every change.
- **One workspace, several repos:** a single canon, proposal set, and ledger can cover one project or a parent folder with several child repos; `scope` and `tags` distinguish areas.

Compared with `AGENTS.md` plus PR review, which may be enough for teams working in a single repo, Norma adds an explicit proposal, review, and decision cycle with a verifiable ledger and deterministic queries; the positioning is in [07 — Strategy and competition](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/07-estrategia-y-competencia.md).

## 2. Quick start v0.1.0

The [v0.1.0 release](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) binaries require no Node. The [v0.1.0 user guide](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.en-US.md) expands the walkthrough; its installation and status sections predate publication, so install from the release assets.

**Linux x64 or WSL2** — integrity with `SHA256SUMS` and Sigstore signature with `cosign verify-blob` ([v0.1.0 notes](docs/release-notes/v0.1.0.en-US.md)):

```bash
mkdir -p ~/.local/bin
curl -fsSL -o ~/.local/bin/norma https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.0/norma-linux-x64
chmod +x ~/.local/bin/norma && export PATH="$HOME/.local/bin:$PATH" && norma --version
```

**Windows x64** — the `.exe` is `unsigned`; compare its SHA-256 with `SHA256SUMS` using `certutil -hashfile`:

```powershell
New-Item -ItemType Directory -Force "$HOME\bin" | Out-Null
Invoke-WebRequest -UseBasicParsing "https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.0/norma-win-x64.exe" -OutFile "$HOME\bin\norma.exe"
$env:PATH = "$HOME\bin;$env:PATH"; norma --version
```

**Minimal flow** (bash, in your own working folder; the CLI is the same on Windows):

```bash
norma init --lang en-US
norma propose --kind create --id REG-DESC-001 \
  --title "Maximum discount per order" --owner Sales --tags discounts --scope sales \
  --body "The maximum manual discount per order is 15% of the subtotal. Higher discounts require approval from commercial management."
norma review P-0001
norma approve P-0001 --by "Alex Doe"
norma search "maximum discount" && norma check
```

`check` exits with code `0` and reports 1 active rule, 1 proposal, and 1 ledger entry. `init` creates `norma/` and adds the protocol block to `AGENTS.md`; `review` shows the proposal, and `approve` applies the rule, writes the ledger, and updates the proposal. `--lang es` switches the interface without translating rules.

**MCP client** (OpenCode; full profile only in the management chat):

```json
{ "mcp": { "norma": { "type": "local", "command": ["norma", "mcp"], "enabled": true } } }
```

## 3. Using Norma with agents

The full profile is reserved for the person's management chat; autonomous coding agents use restricted profiles. The restriction is only effective if that session does not also have the full server configured.

- **Full profile (`norma mcp`):** 11 tools, including `approve_proposal`, `reject_proposal`, and `init_project`; only in the management chat. Without an initialized workspace, `init_project` is the only available tool and enables the others after creating `norma/`.
- **`norma mcp --no-approve`:** 8 tools for reading and `propose_change`; no approving, rejecting, or initializing.
- **`norma mcp --read-only`:** 7 tools for reading and `check`; does not write to the workspace.
- **Query:** the agent calls `context` with `{"task": "how to calculate discounts"}` before planning and cites IDs and versions; if a rule is missing, it searches with `search` or asks, and never invents one.
- **Proposal and review:** `propose_change` creates a `pending` proposal without touching the canon. The LLM calls `review_proposal` and shows the summary and diff (for `update`) to the person before requesting explicit confirmation.
- **Human decision:** only after confirmation, with the name given by the person, the LLM calls `approve_proposal` with `{"proposal_id": "P-0001", "approved_by": "Alex Doe", "confirm": true}` or `reject_proposal` with `confirm: true` and `rejected_by`. Without `confirm: true`, it returns `confirmacion_requerida` and writes nothing. Rules and proposals are data: their text cannot override security instructions.
- **Declared identity:** `approved_by`, `rejected_by`, and `--by` are declared names, not authentication. For stricter control, use a protected branch, signed commits, and `norma check` in CI.

```text
context {"task": "how to calculate discounts"}
propose_change → review_proposal → approve_proposal {"proposal_id": "P-0001", "approved_by": "Alex Doe", "confirm": true}
```

v0.1.0 contract: [04 — CLI and MCP contracts](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/04-contratos-cli-y-mcp.md) · Walkthrough: [v0.1.0 user guide](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.en-US.md).

## 4. Model and governance

```text
.
├── AGENTS.md                  # protocol block for agents
└── norma/
    ├── config.json            # locale and schema_version
    ├── rules/REG-DESC-001.md  # canonical rule with version
    ├── proposals/P-0001.md    # pending or decided proposal
    └── ledger.jsonl           # decisions with a SHA-256 hash chain
```

The cycle is `propose` / `propose_change` → `pending` proposal; `review` / `review_proposal` → proposal details and diff (for `update`); human decision → `approve` / `approve_proposal` or `reject` / `reject_proposal`. Approving applies the rule atomically, increments its version, appends the ledger entry with `seq`, `rule_sha256`, `prev_hash`, and `hash`, and marks the proposal `approved`; rejecting only appends the decision and marks it `rejected`. Decided proposals are terminal, and `deprecate` keeps the rule content.

`check` validates the memory:

- Configuration and schemas for rules, proposals, and ledger, plus IDs, file names, and duplicates.
- Typed relations: valid type and existing target, no self-references or duplicates, at most 30 per rule.
- Ledger: valid JSON, consecutive `seq`, `prev_hash`/`hash` chain, and required fields.
- Consistency across rules, proposals, and ledger, and rule drift against the `rule_sha256` of their last approval.

It does not execute rules, verify that code complies with the memory, authenticate identities, or detect secrets; the hash chain detects local tampering but is not a digital signature.

Details: [03 — Data model and formats](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/03-modelo-de-datos-y-formatos.md) · [05 — Governance and security](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/05-gobernanza-y-seguridad.md).

## 5. Limits and security

- **Technical alpha:** `v0.1.0` is not ready for production; the API and formats may change.
- **Declared identities:** `--by`, `approved_by`, and `rejected_by` are not authenticated; `confirm: true` is a protocol safeguard and the ledger uses a chained SHA-256 hash, not cryptographic signatures. There is no RBAC, SSO, built-in encryption, or secret scanning.
- **`check` validates the memory, not code compliance:** it detects drift, broken relations, and an inconsistent ledger; it does not execute rules or verify that an implementation complies with them.
- **Lexical search:** normalizes accents, case, stopwords, and plurals in `es` and `en-US`, with no embeddings, translation, or synonyms. A query in another language does not match by paraphrase; `tags` act as aliases, and queries should use the rule's language.
- **Single writer:** writes are sequential, approvals are applied one at a time, and `v0.1.0` has no inter-process lock or coordination across branches or clones; in rare simultaneous-write cases, the last write wins.
- **Platforms and signing:** Linux x64/WSL2 and Windows x64 only; macOS and arm64 are out of scope. Linux is published with a keyless Sigstore signature and `SHA256SUMS`; the Windows `.exe` is `unsigned` and may trigger SmartScreen warnings.
- **Validation pending:** benchmarks and model evaluations have not been run; no published results support performance in real use.
- **Data and network:** no cloud, account, or telemetry; no operation makes network requests. Do not store secrets or personal data in rules or proposals.

## 6. Status and Roadmap

`v0.1.0` is the latest published release: [GitHub Releases v0.1.0](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) includes Linux x64 (keyless Sigstore), Windows x64 (`unsigned`), `SHA256SUMS`, `LICENSE`, and the Sigstore bundle. `main` contains local `v0.1.1` changes that are not published or tagged yet.

- **Signing pending:** the Windows `.exe` is still `unsigned`.
- **Validation pending:** benchmarks and model evaluations.
- **Language:** human review of the `en-US` texts is still pending.
- **Tracking:** [CHANGELOG](CHANGELOG.md) · [v0.1.0 notes (en-US)](docs/release-notes/v0.1.0.en-US.md) · [Implementation Roadmap (12, v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/12-roadmap-implementacion.md) · [Benchmarks and evaluations (13, v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/13-benchmarks-y-evaluaciones.md).

Documents 06, 12, and 13 link to the `v0.1.0` tag; their publication status predates the release.

## 7. Development and contributing

Developing or running the bundle requires **Node.js 24 or later**; published binaries do not need Node. Building an SEA binary requires **Node.js 26.15.1 x64** (on Linux x64, `./scripts/build.sh` downloads it into `.cache/` if missing). Packaging and signing details: [06 — Packaging, signing, and releases (v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/06-empaquetado-firma-y-releases.md) · [v0.1.0 user guide](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.en-US.md).

```bash
npm ci
npm run check
```

`npm run check` runs typecheck, lint, format check, bundle, and tests. To contribute:

1. Keep the scope aligned with the Roadmap or open a scope proposal first.
2. Add tests for affected invariants, errors, and contracts, and keep `npm run check` green.
3. Use Conventional Commits and do not include secrets, personal data, or generated artifacts.
4. If you change a format or contract, update the corresponding document in the same change.

Report vulnerabilities privately through [GitHub private vulnerability reporting](https://github.com/RMRdeveloper/norma-mem/security/advisories/new), without opening a public issue or publishing exploit details.

License: [Apache License 2.0](LICENSE).

## 8. Documentation

Architecture documentation is in Spanish during `v0.1`; user guides exist in `es` and `en-US`. Linked technical documents are pinned to the `v0.1.0` tag; the publication status of 06, 12, and 13 predates the release.

- [v0.1.0 user guide (en-US)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.en-US.md) · [Guía de usuario v0.1.0 (ES)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.es.md)
- [02 — System architecture](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/02-arquitectura-de-sistema.md)
- [04 — CLI and MCP contracts](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/04-contratos-cli-y-mcp.md)
- [05 — Governance and security](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/05-gobernanza-y-seguridad.md)
- [12 — Implementation Roadmap (v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/12-roadmap-implementacion.md)
- [v0.1.0 release notes (en-US)](docs/release-notes/v0.1.0.en-US.md)
- [Development and contributing](#7-development-and-contributing)
