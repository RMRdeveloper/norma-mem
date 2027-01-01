# Norma demo — sample workspace

[Versión en español](README.md)

This directory is a **real Norma workspace** ready for trying the CLI, the MCP server, and the governance flow. All data, names, and policies are fictional.

It is not the product's `norma/` directory: it is a complete workspace with its own internal `norma/`, kept separate from the repository's local memory. Copy it to a temporary folder to experiment without touching the repository.

## What it contains

- `norma/config.json` with `locale: "es"`; you can switch the interface language on any invocation with `--lang en-US`.
- `AGENTS.md` with the protocol block for coding agents.
- **7 active rules** in Spanish and English; `REG-FAC-002` is at version 2 after an approved update.
- **5 relation types** declared in the canon: `exception_to`, `part_of`, `depends_on`, `related_to`, and `refines`.
- **12 proposals**: 7 approved `create` proposals, 1 approved `update`, 1 rejected `update`, and **3 pending proposals** for practicing decisions.
- `norma/ledger.jsonl` with a hash-verified chain of 9 decisions.

### Rules

| ID            | Language | Title                                | Version | Relations                                                  |
| ------------- | -------- | ------------------------------------ | ------: | ---------------------------------------------------------- |
| `REG-DEV-001` | ES       | Devoluciones dentro de 30 días       |       1 | —                                                          |
| `REG-DEV-002` | ES       | Plazo reducido en rebajas            |       1 | `exception_to` → `REG-DEV-001`                             |
| `REG-FAC-000` | EN       | Billing policy for online orders     |       1 | —                                                          |
| `REG-FAC-001` | EN       | Invoice issued at shipment           |       1 | `part_of` → `REG-FAC-000`                                  |
| `REG-FAC-002` | EN       | Credit note for refunded orders      |       2 | `depends_on` → `REG-FAC-001`; `related_to` → `REG-DEV-001` |
| `REG-PRE-001` | ES       | Descuento máximo por pedido          |       1 | —                                                          |
| `REG-PRE-002` | ES       | Descuento extraordinario en campañas |       1 | `refines` → `REG-PRE-001`                                  |

### Pending proposals

| Proposal | Kind        | Rule          | Summary                                                                                                 |
| -------- | ----------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| `P-0010` | `update`    | `REG-PRE-001` | Raises the general manual-discount cap from 15% to 20%.                                                 |
| `P-0011` | `create`    | `REG-FAC-003` | New English rule about credit notes for partial refunds; it relates to `REG-FAC-001` and `REG-FAC-002`. |
| `P-0012` | `deprecate` | `REG-PRE-002` | Deprecates the special-campaign discount rule without deleting its content.                             |

## Try it without changing the repository

Copy the demo to a temporary folder and run the commands from there:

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
norma review P-0010
norma review P-0011
norma review P-0012
```

`norma check` should report `No errors or warnings` (in Spanish, `Sin errores ni avisos`) with 7 active rules, 3 pending proposals, and 9 ledger entries.

To practice a decision in the temporary copy:

```bash
norma approve P-0010 --by "Your Name"
norma reject P-0011 --by "Your Name" --reason "The scope of partial refunds still needs review"
norma approve P-0012 --by "Your Name"
norma check
```

Approving `P-0010` updates `REG-PRE-001` to v2; approving `P-0012` deprecates `REG-PRE-002` while keeping it in the history; rejecting `P-0011` does not create `REG-FAC-003`. Each decision appends an entry to the ledger. The rejected `P-0009` proposal in the history already illustrates a rejection on `REG-PRE-001` without changing the rule.

You can also open your management chat in `/tmp/norma-demo` with the MCP server `norma mcp --root /tmp/norma-demo` and ask, for example: "Show me the pending proposals", "Review `P-0010` and show me the diff", or "Verify the memory". For a code agent that only queries, reviews, or verifies, use `norma mcp --read-only --root /tmp/norma-demo` (or `--no-approve` if it must also create proposals); the full profile is reserved for the person's management chat. The chat flow and the CLI reference are in the [user guide (en-US)](../../docs/usuario/guia.en-US.md) and the [guía de usuario (ES)](../../docs/usuario/guia.es.md).

## Ground rules

- Do not hand-edit `norma/rules/`, `norma/proposals/`, or `norma/ledger.jsonl` in a real workspace: changes go through proposals and recorded decisions.
- If you test directly in `examples/demo/`, remember that approving or rejecting changes versioned files in the repository.
- Search is lexical and does not translate rules: Spanish queries find rules written in Spanish and English queries find rules written in English unless they share tags or terms. Use `--lang en-US` to change the interface language, not the content of rules.

## More information

- [Main README (ES)](../../README.md) · [README (en-US)](../../README.en-US.md)
- [Guía de usuario (ES)](../../docs/usuario/guia.es.md) · [User guide (en-US)](../../docs/usuario/guia.en-US.md)
- [06 — Packaging, signing, and releases](../../docs/06-empaquetado-firma-y-releases.md) (in Spanish)
- [03 — Data model and formats](../../docs/03-modelo-de-datos-y-formatos.md) (in Spanish)
