export const MCP_PROFILE_NAMES = ["full", "no-approve", "read-only"] as const;

export type McpProfileName = (typeof MCP_PROFILE_NAMES)[number];

export const MCP_INIT_TOOL = "norma_init_project";
export const MCP_CHECK_TOOL = "norma_check";

export const MCP_WORKSPACE_TOOLS = [
  "norma_context",
  "norma_search_rules",
  "norma_get_rule",
  "norma_list_rules",
  "norma_propose_change",
  "norma_review_proposal",
  "norma_list_proposals",
  "norma_approve_proposal",
  "norma_reject_proposal",
  MCP_CHECK_TOOL,
] as const;

export const MCP_TOOL_NAMES = [MCP_INIT_TOOL, ...MCP_WORKSPACE_TOOLS] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export const MCP_PROFILES: Readonly<Record<McpProfileName, readonly McpToolName[]>> = {
  full: MCP_TOOL_NAMES,
  "no-approve": [
    "norma_context",
    "norma_search_rules",
    "norma_get_rule",
    "norma_list_rules",
    "norma_propose_change",
    "norma_review_proposal",
    "norma_list_proposals",
    "norma_check",
  ],
  "read-only": [
    "norma_context",
    "norma_search_rules",
    "norma_get_rule",
    "norma_list_rules",
    "norma_review_proposal",
    "norma_list_proposals",
    "norma_check",
  ],
};

export interface McpToolAnnotations {
  readonly readOnlyHint: boolean;
  readonly destructiveHint: boolean;
  readonly idempotentHint: boolean;
  readonly openWorldHint: boolean;
}

export const MCP_TOOL_ANNOTATIONS: Readonly<Record<McpToolName, McpToolAnnotations>> = {
  norma_init_project: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_context: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_search_rules: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_get_rule: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_list_rules: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_propose_change: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  norma_review_proposal: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_list_proposals: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_approve_proposal: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_reject_proposal: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  norma_check: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
};

export const MCP_TOOL_LIMITS = {
  contextDefault: 5,
  contextMax: 20,
  searchDefault: 5,
  searchMax: 20,
  listRulesDefault: 50,
  listRulesMax: 100,
  listProposalsDefault: 20,
  listProposalsMax: 50,
} as const;

export function isMcpToolName(value: string): value is McpToolName {
  return MCP_TOOL_NAMES.some((tool) => tool === value);
}

export function isToolInProfile(profile: McpProfileName, tool: McpToolName): boolean {
  return MCP_PROFILES[profile].some((candidate) => candidate === tool);
}

export function visibleToolsForProfile(profile: McpProfileName, hasWorkspace: boolean): readonly McpToolName[] {
  if (profile === "full" && !hasWorkspace) {
    return [MCP_INIT_TOOL];
  }
  return MCP_PROFILES[profile].filter((tool) => tool !== MCP_INIT_TOOL);
}
