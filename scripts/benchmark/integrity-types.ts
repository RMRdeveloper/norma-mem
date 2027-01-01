import type { BinarySpec, BinaryVerifier, CliResult } from "./binary.ts";
import type { FixtureCatalogs } from "./fixture-actions.ts";
import type { McpClient, ToolCallResult } from "./mcp-client.ts";
import type { FixtureDefinition, IntegrityCase, IntegrityIssueExpectation, ResolvedFixture } from "./types.ts";

export interface CommandRecord {
  readonly step: string;
  readonly interface: "cli" | "mcp" | "harness";
  readonly argv?: readonly string[];
  readonly tool?: string;
  readonly args?: unknown;
  readonly exit_code?: number | null;
  readonly signal?: string | null;
  readonly timed_out?: boolean;
  readonly error_code?: string | null;
  readonly is_error?: boolean;
  readonly duration_ms: number;
  readonly fault?: string;
}

export interface CaseAssertion {
  readonly name: string;
  readonly pass: boolean;
  readonly detail?: string;
}

export interface Leftovers {
  readonly lock: boolean;
  readonly journal: boolean;
  readonly tmp: readonly string[];
}

export interface IntegrityCaseResult {
  readonly id: string;
  readonly kind: string;
  readonly pass: boolean;
  readonly interfaces: readonly string[];
  readonly expected_errors: readonly IntegrityIssueExpectation[];
  readonly actual_errors: readonly IntegrityIssueExpectation[];
  readonly actual_errors_mcp: readonly IntegrityIssueExpectation[];
  readonly expected_warnings: readonly IntegrityIssueExpectation[];
  readonly actual_warnings: readonly IntegrityIssueExpectation[];
  readonly actual_stats: Readonly<Record<string, number>> | null;
  readonly workspace_sha256_before: string;
  readonly workspace_sha256_after: string;
  readonly workspace_unchanged: boolean;
  readonly baseline_sha256: string;
  readonly mutations_changed_workspace: boolean | null;
  readonly leftovers: Leftovers;
  readonly commands: readonly CommandRecord[];
  readonly assertions: readonly CaseAssertion[];
  readonly mcp_calls: readonly CommandRecord[];
  readonly repetitions?: readonly Record<string, unknown>[];
  readonly scenarios?: readonly Record<string, unknown>[];
  readonly extra?: Readonly<Record<string, unknown>>;
  readonly duration_ms: number;
  readonly error?: string;
}

export interface IntegrityBlockResult {
  readonly block: "integrity";
  readonly cases: readonly IntegrityCaseResult[];
  readonly fixture_resolved: readonly Record<string, unknown>[];
  readonly gate: { readonly pass: boolean; readonly failures: readonly string[] };
  readonly counts: { readonly cases: number; readonly pass: number; readonly fail: number };
  readonly duration_ms: number;
}

export interface CheckView {
  readonly ok: boolean;
  readonly errors: readonly IntegrityIssueExpectation[];
  readonly warnings: readonly IntegrityIssueExpectation[];
  readonly stats: Readonly<Record<string, number>>;
}

export interface CaseContext {
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  readonly workspace: string;
  readonly template: ResolvedFixture;
  readonly definition: FixtureDefinition;
  readonly caseDef: IntegrityCase;
  readonly refs: Readonly<Record<string, string>>;
  readonly runRoot: string;
  readonly commands: CommandRecord[];
  readonly mcpCalls: CommandRecord[];
  readonly assertions: CaseAssertion[];
  readonly extra: Record<string, unknown>;
  readonly makeClone: (label: string) => string;
}

export interface StaleErrorDetails {
  readonly reason: string | null;
  readonly baseVersion: number | null;
  readonly currentVersion: number | null;
}

export type ExecuteCaseInput = {
  readonly template: ResolvedFixture;
  readonly caseDef: IntegrityCase;
  readonly catalogs: FixtureCatalogs;
  readonly binary: BinarySpec;
  readonly verifier: BinaryVerifier;
  readonly runRoot: string;
};

export interface CliStepRequest {
  readonly step: string;
  readonly args: readonly string[];
  readonly extraEnv?: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
  readonly fault?: string;
}

export interface McpCallRequest {
  readonly step: string;
  readonly tool: string;
  readonly args: Readonly<Record<string, unknown>>;
}

export interface CliCheckOutcome {
  readonly cliView: CheckView | null;
  readonly mcpView: CheckView | null;
  readonly hashBefore: string;
  readonly hashAfter: string;
}

export interface StandardCheckOptions {
  readonly expected: IntegrityCase["expected"];
  readonly expectedExit: number;
  readonly journalExpected?: boolean;
}

export interface OpenMcpOptions {
  readonly workspace: string;
  readonly profile?: "full" | "no-approve" | "read-only";
  readonly locale?: "es" | "en-US";
}

export type McpResultHandler = (result: ToolCallResult) => void;
export type McpSessionHandler = (client: McpClient, workspace: string) => Promise<void>;

export interface CliDecisionCheck {
  readonly label: string;
  readonly result: CliResult;
  readonly expectedCode: string;
}
