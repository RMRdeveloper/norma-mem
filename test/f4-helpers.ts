import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Deps } from "#core/deps.ts";
import { serializeFrontmatter } from "#core/frontmatter.ts";
import { GENESIS_PREV_HASH, buildLedgerEntry, serializeLedgerEntry, sha256Hex } from "#core/ledger.ts";
import {
  approveProposal,
  createProposal,
  rejectProposal,
  type ApproveProposalResult,
  type CreateProposalInput,
  type RejectProposalInput,
  type RejectProposalResult,
} from "#core/proposals.ts";
import { parseRule } from "#core/rule-document.ts";
import { appendLedgerLine, nextProposalId } from "#core/store.ts";
import type { Proposal, WorkspacePaths } from "#core/types.ts";

import { fixedDeps, requireOk, seedProposal } from "./helpers.ts";

export const sequentialDeps: Deps = {
  ...fixedDeps,
  nextProposalId: (paths) => nextProposalId(paths),
};

export interface ProposalFlowResult<ResultType> {
  readonly proposal: Proposal;
  readonly result: ResultType;
}

export function propose(paths: WorkspacePaths, input: CreateProposalInput): Proposal {
  return requireOk(createProposal(paths, { author: "tester", ...input }, sequentialDeps));
}

export function proposeAndApprove(
  paths: WorkspacePaths,
  input: CreateProposalInput,
  by = "Ana Pérez",
): ProposalFlowResult<ApproveProposalResult> {
  const proposal = propose(paths, input);
  const result = requireOk(approveProposal(paths, { proposalId: proposal.id, by }, sequentialDeps));
  return { proposal, result };
}

export function proposeAndReject(
  paths: WorkspacePaths,
  input: CreateProposalInput,
  reason = "Falta aprobación de dirección",
): ProposalFlowResult<RejectProposalResult> {
  const proposal = propose(paths, input);
  const rejectInput: RejectProposalInput = { proposalId: proposal.id, by: "Ana Pérez", reason };
  const result = requireOk(rejectProposal(paths, rejectInput, sequentialDeps));
  return { proposal, result };
}

export function createApprovedRule(
  paths: WorkspacePaths,
  ruleId: string,
  title = "Facturación mensual",
  body = "Las facturas se emiten el último día hábil de cada mes.",
): ProposalFlowResult<ApproveProposalResult> {
  return proposeAndApprove(paths, {
    kind: "create",
    ruleId,
    title,
    owner: "Finanzas",
    body,
  });
}

export function directoryHex(directory: string): Readonly<Record<string, string>> {
  if (!existsSync(directory)) {
    return {};
  }
  const entries = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .toSorted((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  return Object.fromEntries(
    entries.map((entry) => [entry.name, readFileSync(join(directory, entry.name)).toString("hex")]),
  );
}

export interface WorkspaceData {
  readonly rules: Readonly<Record<string, string>>;
  readonly proposals: Readonly<Record<string, string>>;
  readonly ledger: string;
}

export function readWorkspaceData(paths: WorkspacePaths): WorkspaceData {
  return {
    rules: directoryHex(paths.rulesDir),
    proposals: directoryHex(paths.proposalsDir),
    ledger: existsSync(paths.ledgerPath) ? readFileSync(paths.ledgerPath).toString("hex") : "",
  };
}

export function readRuleText(paths: WorkspacePaths, ruleId: string): string {
  return readFileSync(join(paths.rulesDir, `${ruleId}.md`), "utf8");
}

export function readProposalText(paths: WorkspacePaths, proposalId: string): string {
  return readFileSync(join(paths.proposalsDir, `${proposalId}.md`), "utf8");
}

export function writeRuleText(paths: WorkspacePaths, fileName: string, content: string): void {
  writeFileSync(join(paths.rulesDir, fileName), content, "utf8");
}

export function writeProposalText(paths: WorkspacePaths, fileName: string, content: string): void {
  writeFileSync(join(paths.proposalsDir, fileName), content, "utf8");
}

export function writeLedgerText(paths: WorkspacePaths, content: string): void {
  writeFileSync(paths.ledgerPath, content, "utf8");
}

export function seedApprovedRule(paths: WorkspacePaths, markdown: string): void {
  const rule = requireOk(parseRule(markdown));
  writeRuleText(paths, `${rule.id}.md`, markdown);
  seedProposal(
    paths,
    serializeFrontmatter(
      {
        id: "P-0001",
        kind: "create",
        status: "approved",
        rule_id: rule.id,
        title: rule.title,
        author: "tester",
        created_at: fixedDeps.nowIso(),
        owner: rule.owner,
        decided_by: "Ana Pérez",
        decided_at: fixedDeps.nowIso(),
      },
      "Aprobación inicial de la regla.",
    ),
  );
  const entry = requireOk(
    buildLedgerEntry({
      seq: 1,
      ts: fixedDeps.nowIso(),
      action: "approve",
      proposal_id: "P-0001",
      kind: "create",
      rule_id: rule.id,
      rule_version: rule.version,
      by: "Ana Pérez",
      rule_sha256: sha256Hex(markdown),
      prev_hash: GENESIS_PREV_HASH,
    }),
  );
  appendLedgerLine(paths, serializeLedgerEntry(entry));
}
