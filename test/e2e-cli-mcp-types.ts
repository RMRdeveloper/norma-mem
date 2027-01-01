export type Locale = "es" | "en-US";

export interface CreatedProposal {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly kind: string;
  readonly file: string;
  readonly message: string;
}

export interface ApprovedProposal {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly rule_version: number;
  readonly file: string;
  readonly ledger_seq: number;
  readonly message: string;
}

export interface RejectedProposal {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly ledger_seq: number;
  readonly message: string;
}

export interface ReviewedProposal {
  readonly proposal: { readonly id: string; readonly kind: string; readonly status: string; readonly rule_id: string };
  readonly current_rule?: {
    readonly id: string;
    readonly version: number;
    readonly status: string;
    readonly body: string;
  };
  readonly diff?: string;
  readonly review_token: string;
  readonly next_steps: readonly string[];
}

export interface ListedProposals {
  readonly count: number;
  readonly proposals: readonly { readonly proposal_id: string; readonly kind: string; readonly status: string }[];
}

export interface RuleJson {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly version: number;
  readonly owner: string;
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly relations: readonly unknown[];
  readonly source: string | null;
  readonly approved_by: string;
  readonly body: string;
  readonly path: string;
}

export interface GetResult {
  readonly meta: { readonly id: string; readonly status: string; readonly version: number; readonly owner: string };
  readonly body: string;
  readonly path: string;
}

export interface SearchResult {
  readonly query: string;
  readonly results: readonly { readonly id: string }[];
  readonly not_found: boolean;
  readonly message?: string;
}

export interface ContextResult {
  readonly results: readonly unknown[];
  readonly not_found: boolean;
  readonly markdown: string;
}

export const ORIGINAL_BODY = "El descuento manual máximo es del 15 %.";
export const UPDATED_BODY = "El descuento manual máximo es del 20 %.";
export const RETIRED_BODY = "Regla retirada por dirección.";
