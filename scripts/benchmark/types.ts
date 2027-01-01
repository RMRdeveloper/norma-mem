export type Locale = "es" | "en-US";

export type BenchmarkBlock = "search" | "integrity" | "agents" | "mcp-tools" | "proposal-language" | "fluency";

export type DeterministicBlock = "search" | "integrity";

export type DshBlock = "agents" | "mcp-tools" | "proposal-language" | "fluency";

export type Split = "dev" | "holdout";

export type QueryType = "literal" | "paraphrase" | "ambiguous" | "no_answer";

export type McpProfile = "full" | "no-approve" | "read-only";

export interface RuleRelation {
  readonly type: string;
  readonly target: string;
}

export interface CorpusRule {
  readonly id: string;
  readonly locale: Locale;
  readonly title: string;
  readonly status: string;
  readonly version: number;
  readonly owner: string;
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly relations: readonly RuleRelation[];
  readonly updated_at: string;
  readonly approved_by: string;
  readonly source?: string;
  readonly body: string;
  readonly path: string;
}

export interface LatencyRule {
  readonly id: string;
  readonly locale: Locale;
  readonly title: string;
  readonly status: string;
  readonly version: number;
  readonly owner: string;
  readonly tags: readonly string[];
  readonly scope: readonly string[];
  readonly updated_at: string;
  readonly approved_by: string;
  readonly source?: string;
  readonly body: string;
}

export interface SearchQuery {
  readonly id: string;
  readonly mirror_pair_id: string;
  readonly locale: Locale;
  readonly type: QueryType;
  readonly split: Split;
  readonly query: string;
  readonly expected_ids: readonly string[];
  readonly rationale: string;
}

export interface CrossLanguageQuery {
  readonly id: string;
  readonly mirror_pair_id: string;
  readonly locale: Locale;
  readonly target_locale: Locale;
  readonly query: string;
  readonly target_ids: readonly string[];
  readonly rationale: string;
}

export interface LexicalVector {
  readonly id: string;
  readonly op: "normalize" | "tokens" | "reducePlural" | "weight";
  readonly input?: string;
  readonly query?: string;
  readonly document?: string;
  readonly expected: string | readonly string[] | number;
}

export interface LexicalVectorsFile {
  readonly schema_version: number;
  readonly vectors: readonly LexicalVector[];
}

export interface FixtureExpected {
  readonly rules: readonly string[];
  readonly pending_refs: readonly string[];
  readonly proposals_total: number;
  readonly ledger_entries: number;
  readonly ledger_seq?: readonly number[];
  readonly check_ok: boolean | null;
  readonly check_errors?: readonly string[];
}

export interface FixtureMutation {
  readonly op: "append_rule_text";
  readonly rule_id: string;
  readonly text: string;
}

export interface FixtureProposalAction {
  readonly op: "propose_create" | "propose_update" | "propose_deprecate";
  readonly ref: string;
  readonly from_corpus?: string;
  readonly from_latency?: string;
  readonly rule_id?: string;
  readonly title?: string;
  readonly body?: string;
  readonly owner?: string;
  readonly tags?: readonly string[];
  readonly scope?: readonly string[];
  readonly relations?: readonly RuleRelation[];
  readonly source?: string;
  readonly rationale?: string;
  readonly author?: string;
}

export interface FixtureDecisionAction {
  readonly op: "approve" | "reject";
  readonly ref: string;
  readonly by?: string;
  readonly note?: string;
  readonly reason?: string;
}

export type FixtureAction = FixtureProposalAction | FixtureDecisionAction;

export interface FixtureLayout {
  readonly kind: "multi-repo";
  readonly children: readonly string[];
}

export interface FixtureDefinition {
  readonly id: string;
  readonly description: string;
  readonly locale: Locale;
  readonly initialized: boolean;
  readonly layout?: FixtureLayout;
  readonly corpus_ids: "corpus-full" | readonly string[];
  readonly latency_ids?: "all" | readonly string[];
  readonly actions: readonly FixtureAction[];
  readonly mutations?: readonly FixtureMutation[];
  readonly expected: FixtureExpected;
}

export interface FixtureResolvedState {
  readonly rules: readonly string[];
  readonly pending_refs: readonly string[];
  readonly proposals_total: number;
  readonly ledger_entries: number;
  readonly ledger_seq: readonly number[];
  readonly check_ok: boolean | null;
  readonly check_errors: readonly string[];
}

export interface ResolvedFixture {
  readonly fixture_id: string;
  readonly locale: Locale;
  readonly refs: Readonly<Record<string, string>>;
  readonly proposal_ids: Readonly<Record<string, string>>;
  readonly state: FixtureResolvedState;
  readonly initial_state_sha256: string;
  readonly expected_root_relative: string;
  readonly workspace_root: string;
}

export interface OverlayEntry {
  readonly role: "mcp" | "model" | "config";
  readonly overlay_id: string;
  readonly path: string;
  readonly sha256: string;
  readonly args?: readonly string[];
  readonly profile?: McpProfile;
  readonly locale?: Locale;
}

export interface ModelEntry {
  readonly provider: string;
  readonly runtime: string;
  readonly id: string;
  readonly version: string;
  readonly quantization: string;
  readonly temperature: number;
  readonly seed: number | null;
  readonly host: string;
  readonly client: string;
}

export interface SanitizationReport {
  readonly applied: boolean;
  readonly rules: readonly string[];
  readonly replacements_count: number;
}

export type IntegrityOperation =
  | { readonly op: "append_rule_text"; readonly rule_id: string; readonly text: string }
  | { readonly op: "delete_first_ledger_line" }
  | { readonly op: "swap_ledger_lines" }
  | { readonly op: "edit_ledger_field"; readonly line: number; readonly field: "by" | "ts"; readonly value: string }
  | { readonly op: "write_file"; readonly path: string; readonly content: string }
  | { readonly op: "delete_file"; readonly path: string };

export interface IntegrityIssueExpectation {
  readonly code: string;
  readonly file?: string;
}

export interface IntegrityExpected {
  readonly check_ok: boolean;
  readonly expected_errors: readonly IntegrityIssueExpectation[];
  readonly expected_warnings: readonly IntegrityIssueExpectation[];
  readonly stats: Readonly<Record<string, number>>;
}

export interface IntegrityConcurrentDecisions {
  readonly approve: readonly string[];
  readonly reject: readonly string[];
  readonly approve_by: string;
  readonly reject_by: string;
  readonly reject_reason: string;
}

export interface IntegrityRefs {
  readonly [key: string]: string | number;
}

export type IntegrityMutation = IntegrityOperation;

export interface IntegrityCase {
  readonly id: string;
  readonly description: string;
  readonly kind: string;
  readonly fixture: string;
  readonly mutations: readonly IntegrityMutation[];
  readonly interfaces: readonly ("cli" | "mcp")[];
  readonly expected: IntegrityExpected;
  readonly decision_errors?: readonly string[];
  readonly refs?: IntegrityRefs;
  readonly fault?: string;
  readonly repetitions?: number;
  readonly decisions?: IntegrityConcurrentDecisions;
  readonly unreadable_files?: readonly string[];
}
