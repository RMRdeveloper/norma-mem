import type { McpSession } from "./mcp-helpers.ts";

export interface Recorder {
  readonly outputs: Record<string, unknown>;
  readonly shapes: Record<string, unknown>;
}

export interface WorkflowState {
  readonly session: McpSession;
  readonly root: string;
  readonly recorder: Recorder;
}

export interface ProposalCreated {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly kind: string;
  readonly file: string;
  readonly message: string;
}

export interface ProposalSummary {
  readonly proposal_id: string;
  readonly kind: string;
  readonly status: string;
  readonly rule_id: string;
  readonly title: string;
  readonly author: string;
  readonly created_at: string;
  readonly decided_by?: string;
  readonly decision_note?: string;
}

export interface ProposalList {
  readonly count: number;
  readonly proposals: readonly ProposalSummary[];
}

export interface ReviewResult {
  readonly proposal: {
    readonly id: string;
    readonly kind: string;
    readonly status: string;
    readonly title: string;
    readonly author: string;
    readonly body: string;
    readonly tags?: readonly string[];
    readonly owner?: string;
    readonly decided_by?: string;
    readonly decision_note?: string;
  };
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

export interface ApproveResult {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly rule_version: number;
  readonly file: string;
  readonly ledger_seq: number;
  readonly message: string;
}

export interface RejectResult {
  readonly proposal_id: string;
  readonly status: string;
  readonly rule_id: string;
  readonly ledger_seq: number;
  readonly message: string;
}

export interface SearchResult {
  readonly query: string;
  readonly results: readonly {
    readonly id: string;
    readonly title: string;
    readonly version: number;
    readonly status: string;
    readonly owner: string;
    readonly score: number;
    readonly snippet: string;
    readonly path: string;
  }[];
  readonly not_found: boolean;
  readonly message?: string;
}

export interface CheckResult {
  readonly ok: boolean;
  readonly errors: readonly unknown[];
  readonly warnings: readonly unknown[];
  readonly stats: {
    readonly rules: number;
    readonly active: number;
    readonly deprecated: number;
    readonly proposals: number;
    readonly pending: number;
    readonly ledger_entries: number;
  };
}

export interface WorkflowOutput {
  readonly outputs: Readonly<Record<string, unknown>>;
  readonly shapes: Readonly<Record<string, unknown>>;
  readonly contextFound: string;
  readonly contextEmpty: string;
  readonly ruleMarkdown: string;
}
