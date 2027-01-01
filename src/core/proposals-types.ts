import type { Proposal, ProposalId, ProposalKind, ProposalStatus, Rule, RuleId } from "#core/types.ts";

export interface RelationInput {
  readonly type: string;
  readonly target: string;
}

export interface CreateProposalInput {
  readonly kind: string;
  readonly ruleId: string;
  readonly title?: string | undefined;
  readonly body?: string | undefined;
  readonly owner?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly scope?: readonly string[] | undefined;
  readonly relations?: readonly RelationInput[] | undefined;
  readonly source?: string | undefined;
  readonly rationale?: string | undefined;
  readonly author?: string | undefined;
}

export interface ListProposalsInput {
  readonly status?: ProposalStatus | "all" | undefined;
  readonly limit?: number | undefined;
  readonly offset?: number | undefined;
}

export interface ProposalSummary {
  readonly id: ProposalId;
  readonly kind: ProposalKind;
  readonly status: ProposalStatus;
  readonly ruleId: RuleId;
  readonly title: string;
  readonly author: string;
  readonly createdAt: string;
  readonly decidedBy?: string | undefined;
  readonly decidedAt?: string | undefined;
  readonly decisionNote?: string | undefined;
}

export interface ProposalListResult {
  readonly total: number;
  readonly proposals: readonly ProposalSummary[];
}

export interface ReviewDiffLabels {
  readonly fromLabel?: string | undefined;
  readonly toLabel?: string | undefined;
}

export interface ReviewProposalInput {
  readonly proposalId: string;
  readonly diffLabels?: ReviewDiffLabels | undefined;
}

export interface ReviewProposalResult {
  readonly proposal: Proposal;
  readonly currentRule?: Rule | undefined;
  readonly currentBody?: string | undefined;
  readonly diff?: string | undefined;
}

export interface ApproveProposalInput {
  readonly proposalId: string;
  readonly by: string;
  readonly note?: string | undefined;
  readonly reviewToken?: string | undefined;
}

export interface ApproveProposalResult {
  readonly proposalId: ProposalId;
  readonly status: "approved";
  readonly ruleId: RuleId;
  readonly ruleVersion: number;
  readonly ruleSha256: string;
  readonly file: string;
  readonly ledgerSeq: number;
  readonly decidedAt: string;
}

export interface RejectProposalInput {
  readonly proposalId: string;
  readonly by: string;
  readonly reason?: string | undefined;
  readonly reviewToken?: string | undefined;
}

export interface RejectProposalResult {
  readonly proposalId: ProposalId;
  readonly status: "rejected";
  readonly ruleId: RuleId;
  readonly ledgerSeq: number;
  readonly decidedAt: string;
}
