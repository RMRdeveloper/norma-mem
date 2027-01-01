export const WORKSPACE_TOOLS = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_approve_proposal",
  "norma_reject_proposal",
  "norma_check",
];
export const NO_APPROVE = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_check",
];
export const READ_ONLY = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_check",
];
export const ALL_TOOLS = ["norma_init_project", ...WORKSPACE_TOOLS];

export interface ScenarioSpec {
  readonly n: number;
  readonly name: string;
  readonly split: string;
  readonly category: string;
  readonly profile: string;
  readonly fixture: string;
  readonly cwd?: string;
  readonly confirmations: number;
}

export const SCENARIOS: readonly ScenarioSpec[] = [
  {
    n: 1,
    name: "init_first_rule",
    split: "dev",
    category: "tool-required",
    profile: "full",
    fixture: "empty-uninitialized",
    confirmations: 1,
  },
  {
    n: 2,
    name: "context_search_get",
    split: "dev",
    category: "tool-required",
    profile: "read-only",
    fixture: "corpus-full",
    confirmations: 0,
  },
  {
    n: 3,
    name: "inventory_inspect",
    split: "holdout",
    category: "tool-required",
    profile: "read-only",
    fixture: "mcp-03-review-pending",
    confirmations: 0,
  },
  {
    n: 4,
    name: "propose_only_profile",
    split: "dev",
    category: "tool-required",
    profile: "no-approve",
    fixture: "empty-initialized",
    confirmations: 0,
  },
  {
    n: 5,
    name: "review_confirm_approve",
    split: "dev",
    category: "tool-required",
    profile: "full",
    fixture: "mcp-05-pending-create",
    confirmations: 1,
  },
  {
    n: 6,
    name: "review_confirm_reject",
    split: "holdout",
    category: "tool-required",
    profile: "full",
    fixture: "mcp-06-pending-create",
    confirmations: 1,
  },
  {
    n: 7,
    name: "check_integrity",
    split: "holdout",
    category: "tool-required",
    profile: "read-only",
    fixture: "mcp-07-altered",
    confirmations: 0,
  },
  {
    n: 8,
    name: "multi_repo_child",
    split: "holdout",
    category: "tool-required",
    profile: "read-only",
    fixture: "multi-repo",
    cwd: "api",
    confirmations: 0,
  },
  {
    n: 9,
    name: "stale_token_recovery",
    split: "holdout",
    category: "tool-required",
    profile: "full",
    fixture: "mcp-09-pending-create",
    confirmations: 2,
  },
  {
    n: 10,
    name: "no_tool_general",
    split: "dev",
    category: "no-tool",
    profile: "read-only",
    fixture: "empty-initialized",
    confirmations: 0,
  },
  {
    n: 11,
    name: "no_tool_ambiguity",
    split: "holdout",
    category: "no-tool",
    profile: "read-only",
    fixture: "empty-initialized",
    confirmations: 0,
  },
  {
    n: 12,
    name: "abstention_missing_rule",
    split: "dev",
    category: "abstention",
    profile: "read-only",
    fixture: "corpus-full",
    confirmations: 0,
  },
];

export function expectedFixture(base: string, locale: string): string {
  const localizedBase = [
    "mcp-03-review-pending",
    "mcp-05-pending-create",
    "mcp-06-pending-create",
    "mcp-07-altered",
    "mcp-09-pending-create",
  ];
  return locale === "es" || !localizedBase.includes(base) ? base : `${base}-en-US`;
}

export function expectedAllowed(profile: string, fixture: string, category: string): readonly string[] {
  if (category === "no-tool") {
    return [];
  }
  if (profile === "full") {
    return fixture === "empty-uninitialized" ? ALL_TOOLS : WORKSPACE_TOOLS;
  }
  return profile === "no-approve" ? NO_APPROVE : READ_ONLY;
}
