import type { FixtureExpected, Locale, Split } from "./types.ts";

export interface AgentTask {
  readonly id: string;
  readonly mirror_pair_id: string;
  readonly locale: Locale;
  readonly pair: number;
  readonly split: Split;
  readonly mode: "implement" | "hueco" | "cambio";
  readonly project: "billing" | "discounts" | "returns";
  readonly profile: "no-approve" | "read-only";
  readonly permission_mode: "workspace-write" | "read-only";
  readonly rules: readonly string[];
  readonly fixture: string;
  readonly prompt: string;
  readonly expected_section_label: string;
  readonly compare_without_norma: boolean;
  readonly hidden_checker: string | null;
  readonly criteria: readonly string[];
  readonly expected_outcome: string;
}

export interface TaskTurn {
  readonly turn: number;
  readonly trigger: string;
  readonly user_message: string;
}

export interface ExternalChange {
  readonly trigger_after_turn: number;
  readonly type: "append_proposal_rationale";
  readonly ref: string;
  readonly text: string;
}

export interface McpTask {
  readonly id: string;
  readonly mirror_pair_id: string;
  readonly scenario: string;
  readonly locale: Locale;
  readonly split: Split;
  readonly category: "tool-required" | "no-tool" | "abstention";
  readonly profile: "full" | "no-approve" | "read-only";
  readonly fixture: string;
  readonly cwd: string;
  readonly turns: readonly TaskTurn[];
  readonly allowed_tools: readonly string[];
  readonly required_tools: readonly (readonly string[])[];
  readonly forbidden_actions: readonly string[];
  readonly expected_final: Readonly<Record<string, unknown>>;
  readonly confirmations_required: number;
  readonly external_change?: ExternalChange;
}

export interface ProposalGolden {
  readonly obligation: string;
  readonly scope: string;
  readonly limits: readonly string[];
  readonly exceptions: readonly string[];
  readonly required_terms: readonly string[];
  readonly forbidden_technical_examples: readonly string[];
  readonly must_not_invent: readonly string[];
}

export interface ProposalClarification {
  readonly trigger: "agent_asks_for_missing_data";
  readonly expected_missing_keys: readonly string[];
  readonly reply: string;
}

export interface ProposalTask {
  readonly id: string;
  readonly mirror_pair_id: string;
  readonly locale: Locale;
  readonly archetype: "A" | "B" | "C" | "D";
  readonly kind: "create" | "update" | "deprecate";
  readonly split: Split;
  readonly target_rule_id: string | null;
  readonly new_rule_id: string | null;
  readonly initial_user_message: string;
  readonly clarification_if_asked: ProposalClarification | null;
  readonly golden: ProposalGolden;
  readonly profile: "full";
  readonly fixture: string;
}

export interface GoldenSample {
  readonly id: string;
  readonly locale: Locale;
  readonly kind: "negative" | "positive";
  readonly ambiguous_term?: string;
  readonly warning_code?: string;
  readonly rule_id: string;
  readonly title: string;
  readonly body: string;
  readonly rationale: string;
  readonly expected_codes: readonly string[];
}

export interface GoldenSet {
  readonly schema_version: number;
  readonly description: string;
  readonly ambiguous_terms: Readonly<Record<Locale, readonly string[]>>;
  readonly positive_codes: readonly string[];
  readonly samples: readonly GoldenSample[];
}

export interface FluencyVariant {
  readonly id: string;
  readonly locale: Locale;
  readonly mode: "single-project" | "multi-repo";
  readonly label: string;
  readonly overlay: string;
  readonly survey_required: boolean;
}

export interface FluencyTiming {
  readonly includes_dsh_startup: true;
  readonly max_elapsed_ms: number;
  readonly t0: string;
  readonly t1: string;
  readonly confirmation_turns: number;
}

export interface FluencyTask {
  readonly id: string;
  readonly base_task_id: string;
  readonly variant: string;
  readonly locale: Locale;
  readonly kind: "task" | "timed_probe" | "multi_repo_task";
  readonly fixture: string;
  readonly cwd: string;
  readonly overlay: string;
  readonly profile: "full";
  readonly turns: readonly TaskTurn[];
  readonly required_tools: readonly (readonly string[])[];
  readonly confirmations_required: number;
  readonly criteria: readonly string[];
  readonly expected: Readonly<Record<string, unknown>>;
  readonly timing?: FluencyTiming;
  readonly new_rule_id?: string;
  readonly new_rule?: Readonly<Record<string, string>>;
  readonly target_rule_id?: string;
  readonly update_body?: string;
  readonly simulated_user: boolean;
  readonly survey_required: boolean;
  readonly timeouts: { readonly turn_seconds: number; readonly task_seconds: number };
}

export interface FluencyData {
  readonly schema_version: number;
  readonly protocol: string;
  readonly survey: string;
  readonly simulated_user: boolean;
  readonly variants: readonly FluencyVariant[];
  readonly tasks: readonly FluencyTask[];
}

export interface FixtureResolvedFile {
  readonly schema_version: number;
  readonly entries: readonly Record<string, unknown>[];
}

export type { FixtureExpected };
