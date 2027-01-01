import { PROPOSAL_STATUSES, type ProposalKind, type ProposalStatus } from "#core/types.ts";

export const MAX_SEARCH_LIMIT = 50;
export const MAX_CONTEXT_LIMIT = 20;
export const LIST_STATUS_FILTERS = ["active", "deprecated", "all"] as const;
export const REVIEW_STATUS_FILTERS = [...PROPOSAL_STATUSES, "all"] as const;
export const DEFAULT_LIST_STATUS: (typeof LIST_STATUS_FILTERS)[number] = "active";
export const DEFAULT_REVIEW_STATUS: ProposalStatus = "pending";
export const DEFAULT_PROPOSAL_KIND: ProposalKind = "create";

export type ListStatusFilter = (typeof LIST_STATUS_FILTERS)[number];
export type ReviewStatusFilter = (typeof REVIEW_STATUS_FILTERS)[number];
