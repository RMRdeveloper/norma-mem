# Norma

**Persistent business-logic memory for coding agents.**

[![Release](https://img.shields.io/github/v/release/RMRdeveloper/norma-mem?label=release)](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1)
[![CI main](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >=24 (dev)](https://img.shields.io/badge/Node.js-%3E%3D24%20%28dev%29-339933)](package.json)

> **Status:** technical alpha; not ready for production. Maintenance release; M5 remains **NO-GO** and does not close F12 or F11.<br>
> **Platforms:** Linux x64 with keyless Sigstore signature and `SHA256SUMS`; Windows x64 ships **unsigned**, without a signature, and may show SmartScreen warnings.<br>
> **Links:** [v0.1.1 release](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) · [v0.1.1 notes (en-US)](docs/release-notes/v0.1.1.en-US.md) · [Limits and security](#5-limits-and-security)

**Language:** English (en-US) · [Español (ES)](README.es.md)

## 1. What Norma is and who it is for

Norma is a local business-logic memory for teams working with coding agents. It stores company rules as Markdown with YAML frontmatter in `norma/rules/`, versioned in Git. Agents consult those rules before planning or coding; when a rule is missing or needs to change, they propose a modification that a person reviews and decides. Every approval or rejection is recorded in a ledger with a SHA-256 hash chain.

The CLI and the MCP server over `stdio` share the same deterministic core. It requires no account, server, or network at runtime.

### An everyday example: returns in an online store

Imagine an online store whose policy says: "Orders can be returned within 30 days of delivery." That is a business rule. If customer service needs an exception for personalized products, the exception is also a rule. Norma keeps both versioned with the project so that people and agents consult the same source.

An agent about to change the returns flow checks the policy before writing code. If it finds that the exception is missing, it creates a proposal; it does not edit the canon on its own. The person sees the diff, confirms, and decides. If they approve, the rule and its version are recorded in the ledger; if they reject, that is recorded too. The agent works from the company's criteria instead of loose instructions in a chat.

### What rule relations add

A rule rarely lives alone. Norma's **typed relations** connect rules to each other so the business context is explicit:

- `exception_to`: this rule is an exception to another rule (for example, personalized products versus the general returns policy).
- `depends_on`: this rule depends on another rule to apply.
- `supersedes`: this rule replaces an earlier one.
- `refines`, `part_of`, and `related_to`: this rule refines, is part of, or relates to another rule.

These links help people and agents understand exceptions, dependencies, and replacements without guessing. `check` validates that the type and target exist, with no self-references or duplicates and at most 30 relations per rule. A relation documents the link; by itself it does not change the state or content of the related rule.

In practice, Norma provides:

- **Auditable human governance:** agents propose; a person reviews the diff, approves or rejects, and every decision is recorded in `norma/ledger.jsonl`.
- **Deterministic context by rule and version:** queries return rules with their ID and version and process `es` and `en-US`, without embeddings or generative models. By default, `norma_context`, `norma_search_rules`, and `norma_list_rules` (and `context`, `search`, and `list` in the CLI) operate on active rules; `norma_get_rule` / `show` retrieve any rule by ID, whether active or deprecated.
- **Verifiable integrity:** `check` validates schemas, typed relations, proposals, the ledger chain, rule drift, and decision consistency after every change.
- **One workspace, several repos:** a single canon, proposal set, and ledger can cover one project or a parent folder with several child repos; `scope` and `tags` distinguish areas.

### When is AGENTS.md + PR enough, and when does Norma add value?

If the team works in a single repository, rules change rarely, and PR review already keeps people and agents aligned, `AGENTS.md` + PR may be enough. Norma adds value when several people or agents need a shared, versioned, queryable source of business rules; when proposals must stay separate from approved changes and every decision must leave a trace; when there are exceptions or rules that supersede one another; or when the same criteria must serve several repos. It does not replace code review or the project's tests. The positioning is in [07 — Strategy and competition](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/07-estrategia-y-competencia.md).

## 2. Quick start v0.1.1

The [v0.1.1 release](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) binaries require no Node. The [v0.1.1 user guide](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.en-US.md) expands the walkthrough; use the release assets to install. What changed in this version is summarized in the [v0.1.1 notes (en-US)](docs/release-notes/v0.1.1.en-US.md) and [ES](docs/release-notes/v0.1.1.es.md).

**Linux x64 or WSL2** — integrity with `SHA256SUMS` and Sigstore signature with `cosign verify-blob` ([verification in the v0.1.1 notes](docs/release-notes/v0.1.1.en-US.md#artifact-verification)):

```bash
mkdir -p ~/.local/bin
curl -fsSL -o ~/.local/bin/norma https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.1/norma-linux-x64
chmod +x ~/.local/bin/norma && export PATH="$HOME/.local/bin:$PATH" && norma --version
```

**Windows x64** — the `.exe` is **unsigned**, without a signature, and may show SmartScreen warnings. Also download `SHA256SUMS` and verify the hash before running; if it does not match, the script deletes the file and stops:

```powershell
New-Item -ItemType Directory -Force "$HOME\bin" | Out-Null
$base = "https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.1"
Invoke-WebRequest -UseBasicParsing "$base/norma-win-x64.exe" -OutFile "$HOME\bin\norma.exe"
Invoke-WebRequest -UseBasicParsing "$base/SHA256SUMS" -OutFile "$HOME\bin\SHA256SUMS"
$expected = ((Select-String -Path "$HOME\bin\SHA256SUMS" -Pattern '\s\*?norma-win-x64\.exe\s*$' | Select-Object -First 1).Line -split '\s+')[0].ToLower()
$actual = (Get-FileHash "$HOME\bin\norma.exe" -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected) { Remove-Item "$HOME\bin\norma.exe"; throw "SHA-256 mismatch; norma.exe was removed." }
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

- **Full profile (`norma mcp`):** 11 tools in total with the stable `norma_*` prefix: `norma_init_project`, `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma_propose_change`, `norma_review_proposal`, `norma_list_proposals`, `norma_approve_proposal`, `norma_reject_proposal`, and `norma_check`. In a workspace, 10 are visible; `norma_init_project` is available only without a workspace and enables the others after creating `norma/`. Management chat only.
- **`norma mcp --no-approve`:** 8 tools in total: 7 read tools and `norma_propose_change`; no approving, rejecting, or initializing.
- **`norma mcp --read-only`:** 7 read tools, including `norma_check`; does not create proposals or make decisions. Without a pending journal it is read-only; if `norma/.decision-pending.json` exists, `norma_check` may complete its roll-forward to recover an interrupted decision.
- **Query:** the agent calls `norma_context` with `{"task": "how to calculate discounts"}` before planning and cites IDs and versions; if a rule is missing, it searches with `norma_search_rules` or asks, and never invents one.
- **Proposal and review:** `norma_propose_change` creates a `pending` proposal without touching the canon. The LLM calls `norma_review_proposal`, which returns a `review_token` bound to the proposal and the current rule version/hash, and shows the summary and diff (for `update`) to the person before requesting explicit confirmation.
- **Human decision:** only after confirmation, with the name given by the person and the current `review_token`, the LLM calls `norma_approve_proposal` with `proposal_id`, `approved_by`, `confirm: true`, and `review_token`, or `norma_reject_proposal` with `proposal_id`, `confirm: true`, `rejected_by`, and `review_token`. If the review is missing or the token no longer matches because the proposal or the rule changed, it returns `revision_requerida` without writing; without `confirm: true`, it returns `confirmacion_requerida`. Rules and proposals are data: their text cannot override security instructions.
- **MCP compatibility:** the `norma_*` prefix in `v0.1.1` is a breaking change for clients configured with the previous names; update the MCP server configuration, tool allowlists, prompts, and calls. `norma_get_rule` takes the `rule_id` parameter, not `id`.
- **Declared identity:** `approved_by`, `rejected_by`, and `--by` are declared names, not authentication. The `review_token` attests that a specific version was reviewed, but it does not prove who confirms. For stricter control, use a protected branch, signed commits, and `norma check` in CI.

```text
norma_context {"task": "how to calculate discounts"}
norma_propose_change → norma_review_proposal (returns review_token)
→ norma_approve_proposal {"proposal_id": "P-0001", "approved_by": "Alex Doe", "confirm": true, "review_token": "<token returned by norma_review_proposal>"}
```

v0.1.1 contract: [04 — CLI and MCP contracts](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/04-contratos-cli-y-mcp.md) · Walkthrough: [v0.1.1 user guide](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.en-US.md).

## 4. Model and governance

```text
.
├── AGENTS.md                  # protocol block for agents
└── norma/
    ├── config.json            # locale and schema_version
    ├── .decision.lock         # transient decision lock (do not version)
    ├── .decision-pending.json # transient recovery journal (do not version)
    ├── rules/REG-DESC-001.md  # canonical rule with version
    ├── proposals/P-0001.md    # pending or decided proposal
    └── ledger.jsonl           # decisions with a SHA-256 hash chain
```

The cycle is `propose` / `norma_propose_change` → `pending` proposal; `review` / `norma_review_proposal` → proposal details, diff (for `update`), and, over MCP, `review_token`; human decision → `approve` / `norma_approve_proposal` or `reject` / `norma_reject_proposal`. Approving applies the rule atomically, increments its version, appends the ledger entry with `seq`, `rule_sha256`, `prev_hash`, and `hash`, and marks the proposal `approved`; rejecting only appends the decision and marks it `rejected`. Decided proposals are terminal, and `deprecate` keeps the rule content.

### What changed in v0.1.1

- **Verified proposal base:** `update` and `deprecate` proposals store `base_version` and `base_sha256` of the rule they are created from. Approval revalidates them under the decision lock; if the rule changed or an old proposal lacks that pair, the operation fails with `propuesta_desactualizada` without writing, instead of silently overwriting an already approved change.
- **Serialized, recoverable decisions:** `approve`/`reject` (CLI and MCP) are serialized within a workspace with `norma/.decision.lock`; if another process holds the lock, they return `bloqueo_ocupado` without writing. Before applying changes they write the `norma/.decision-pending.json` journal; if the process dies halfway, the next decision or `norma check` completes the decision by idempotent roll-forward. If the journal cannot be recovered, `check` reports the `decision_pendiente` issue. Both files are transient and must not be versioned.
- **Fail-closed reads:** if a rule or proposal cannot be read or parsed, `search`/`context`/`list`/`show` and decisions fail closed with `memoria_ilegible` and the list of affected files; no partial results are returned and nothing is written. `check` still reports `regla_invalida`/`propuesta_invalida`; after the file is repaired or restored, the operation recovers.
- **MCP `norma_*` contract:** all 11 tools use the stable `norma_*` prefix, with strict schemas and localized descriptions; the review gate with `review_token` and `confirm: true` is detailed in section 3 and is incompatible with the previous names.
- **Documentation:** the bilingual guides and notes reflect these changes and the real limits of the alpha. Full details are in the [v0.1.1 release notes (en-US)](docs/release-notes/v0.1.1.en-US.md), [ES](docs/release-notes/v0.1.1.es.md), and [ADR-024](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/09-registro-de-decisiones-adr.md).

`check` validates the memory:

- Configuration and schemas for rules, proposals, and ledger, plus IDs, file names, and duplicates.
- Typed relations: valid type and existing target, no self-references or duplicates, at most 30 per rule.
- Ledger: valid JSON, consecutive `seq`, `prev_hash`/`hash` chain, and required fields.
- Consistency across rules, proposals, and ledger, and rule drift against the `rule_sha256` of their last approval.
- Decision journal: if `.decision-pending.json` cannot be recovered, it reports `decision_pendiente`.

It does not execute rules, verify that code complies with the memory, authenticate identities, or detect secrets; the hash chain detects local tampering but is not a digital signature.

Details: [03 — Data model and formats](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/03-modelo-de-datos-y-formatos.md) · [05 — Governance and security](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/05-gobernanza-y-seguridad.md).

## 5. Limits and security

- **Technical alpha:** `v0.1.1` is not ready for production; the API and formats may change. This is a maintenance release: M5 remains **NO-GO** and does not close F12 or F11. User verification (M3) remains pending.
- **What it is not:** Norma is not an authentication or authorization system: it provides no RBAC, SSO, or real identity verification. It does not execute rules or verify that application code complies with them; it does not replace code review, tests, or secret scanning.
- **Brief threat model:** `--by`, `approved_by`, and `rejected_by` are declared identities and are not authenticated; `confirm: true` is a protocol safeguard. The `review_token` binds the decision to a specific version of the proposal and rule, but it does not prove who confirmed. The ledger uses a SHA-256 hash chain, is not signed, and does not protect against an attacker who controls the whole machine. There is no built-in encryption or secret scanning. For stronger control, use a protected branch, signed commits, `norma check` in CI, and CLI or PR approval.
- **`check` validates the memory, not code compliance:** it detects drift, broken relations, an inconsistent ledger, and unrecoverable decision journals; it does not execute rules or verify that an implementation complies with them. If a recoverable pending decision journal exists, `norma_check` completes its roll-forward idempotently, even in `--read-only`; without a journal, it does not write.
- **Lexical search:** normalizes accents, case, stopwords, and plurals in `es` and `en-US`, with no embeddings, translation, or synonyms. A query in another language does not match by paraphrase; author-declared `tags` act as a bridge for aliases and synonyms (for example, `refunds` as a tag on a returns rule), and queries should use the rule's language.
- **Single writer per workspace:** `.decision.lock` and `.decision-pending.json` serialize and recover decisions within one workspace, not across branches or clones. The ledger is a single chain: two branches creating or approving proposals in parallel collide in IDs and `seq`; on a merge conflict, keep the branch already integrated and redo the other decision as a new proposal on the updated branch.
- **Platforms and signing:** Linux x64/WSL2 and Windows x64 only; macOS and arm64 are out of scope. Linux is published with a keyless Sigstore signature and `SHA256SUMS`; the Windows `.exe` is **unsigned**, without a signature, and may show SmartScreen warnings. SignPath Foundation signing belongs to F11 and remains pending.
- **Validation status (M5 remains NO-GO):** the v0.2 matrix is closed (8/8 model blocks and 3 deterministic runs). Deterministic search and integrity tests report **PASS**. Gate M5 is not approved: in v0.2 both models fail the hard language gate (`semantic_fidelity=0` for DeepSeek, 2 proposals, and for Muse, `LANG-EN-D-CREATE`); in v0.1, Muse's security NO-GO remains. Muse v0.2 passes agents, mcp-tools (0 security violations), and fluency; DeepSeek passes agents and mcp-tools and misses a fluency quality objective, not a hard gate. Deterministic PASS results do not amount to full product approval. Results and limits: [docs/validacion-v0.1.md](docs/validacion-v0.1.md).
- **Data and network:** no cloud, account, or telemetry; no operation makes network requests. Do not store secrets or personal data in rules or proposals.

Threat model and privacy: [05 — Governance and security](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/05-gobernanza-y-seguridad.md).

## 6. Status and Roadmap

`v0.1.1` is the latest published release: [GitHub Releases v0.1.1](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) includes Linux x64 (keyless Sigstore signature), Windows x64 (**unsigned**, without a signature), `SHA256SUMS`, `LICENSE`, and the Sigstore bundle. It is a maintenance release of the technical alpha focused on decision integrity, the MCP contract, and documentation.

- **M5 remains NO-GO:** it does not close F12 or F11. The v0.2 matrix is closed and deterministic search and integrity tests are **PASS**; the NO-GO remains due to hard language failures in both models in v0.2 (and Muse's security failure in v0.1). Muse v0.2 passes agents, mcp-tools, and fluency, but fails the hard language gate; DeepSeek passes agents and mcp-tools and fails language and one fluency objective. Details in [docs/validacion-v0.1.md](docs/validacion-v0.1.md).
- **F11 pending:** the Windows `.exe` remains **unsigned**, without a signature, and may show SmartScreen warnings; SignPath Foundation is not applied.
- **Language:** human review of the `en-US` texts is still pending.
- **Tracking:** [CHANGELOG](CHANGELOG.md) · [v0.1.1 notes (en-US)](docs/release-notes/v0.1.1.en-US.md) · [v0.1.1 notes (ES)](docs/release-notes/v0.1.1.es.md) · [Implementation Roadmap (12, v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/12-roadmap-implementacion.md) · [Benchmarks and evaluations (13, v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/13-benchmarks-y-evaluaciones.md).

The linked technical documents are pinned to the `v0.1.1` tag; `main` may contain later changes.

## 7. Development and contributing

Developing or running the bundle requires **Node.js 24 or later**; published binaries do not need Node. Building an SEA binary requires **Node.js 26.15.1 x64** (on Linux x64, `./scripts/build.sh` downloads it into `.cache/` if missing). Packaging and signing details: [06 — Packaging, signing, and releases (v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/06-empaquetado-firma-y-releases.md) · [v0.1.1 user guide](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.en-US.md).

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

Architecture documentation is in Spanish during `v0.1`; user guides exist in `es` and `en-US`. Linked technical documents are pinned to the `v0.1.1` tag.

- [v0.1.1 user guide (en-US)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.en-US.md) · [Guía de usuario v0.1.1 (ES)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.es.md)
- [02 — System architecture](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/02-arquitectura-de-sistema.md)
- [04 — CLI and MCP contracts](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/04-contratos-cli-y-mcp.md)
- [05 — Governance and security](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/05-gobernanza-y-seguridad.md)
- [12 — Implementation Roadmap (v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/12-roadmap-implementacion.md)
- [v0.1.1 release notes (en-US)](docs/release-notes/v0.1.1.en-US.md) · [ES](docs/release-notes/v0.1.1.es.md)
- [Development and contributing](#7-development-and-contributing)
