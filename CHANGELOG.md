# norma-mem

## 0.1.1

### Patch Changes

- cdce9e2: Adopt Changesets for versioning, changelog generation, and release tagging.
- fd3f8d1: Harden decision integrity and align the MCP contract for v0.1.1.

  - Guard `update` and `deprecate` proposals with `base_version`/`base_sha256` and reject stale approvals with `propuesta_desactualizada` instead of silently overwriting an approved change.
  - Serialize decisions per workspace with a `.decision.lock` file and a `.decision-pending.json` roll-forward journal; return `bloqueo_ocupado` while the lock is held and report the `decision_pendiente` check issue when a pending journal cannot be recovered.
  - Make reads and decisions fail closed with `memoria_ilegible` when a rule or proposal cannot be read or parsed, listing the affected files.
  - Align the MCP server with `REG-MCP-001`: stable `norma_*` tool names, strict schemas, `norma_get_rule` with `rule_id`, `review_token` from `norma_review_proposal` plus literal `confirm: true` on approve/reject, `revision_requerida` when the token is missing or stale, and actionable errors.
  - Document positioning and limits, single-writer merge recovery, integrity scenarios for F12, ADR-024, and bilingual v0.1.1 release notes.

## 0.1.0

Initial public release (2027-01-01): local canon, MCP and CLI adapters, bilingual search, ledger, SEA binaries, and the `v0.1.0` GitHub Release with Linux Sigstore signature and unsigned Windows `.exe`. See [release notes (ES)](docs/release-notes/v0.1.0.es.md) and [release notes (en-US)](docs/release-notes/v0.1.0.en-US.md).
