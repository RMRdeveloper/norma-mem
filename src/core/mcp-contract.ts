export const MCP_PROFILE_NAMES = ["full", "no-approve", "read-only"] as const;

export type McpProfileName = (typeof MCP_PROFILE_NAMES)[number];

export const MCP_TOOL_NAMES = [
  "init_project",
  "context",
  "search",
  "get",
  "list_rules",
  "list_proposals",
  "review_proposal",
  "propose_change",
  "approve_proposal",
  "reject_proposal",
  "check",
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export const MCP_PROFILES: Readonly<Record<McpProfileName, readonly McpToolName[]>> = {
  full: MCP_TOOL_NAMES,
  "no-approve": [
    "context",
    "search",
    "get",
    "list_rules",
    "list_proposals",
    "review_proposal",
    "propose_change",
    "check",
  ],
  "read-only": ["context", "search", "get", "list_rules", "list_proposals", "review_proposal", "check"],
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
    return ["init_project"];
  }
  return MCP_PROFILES[profile];
}
