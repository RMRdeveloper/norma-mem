import type { McpToolName } from "#core/mcp-contract.ts";

export const DEFAULT_PROPOSAL_ID = "P-0001";

const TOOL_EXAMPLE_BUILDERS: Readonly<Record<McpToolName, (proposalId: string) => string>> = {
  norma_init_project: () => '{"locale":"es","agents":true}',
  norma_context: () => '{"task":"descuentos manuales por pedido","limit":5}',
  norma_search_rules: () => '{"query":"descuento manual","limit":5,"include_deprecated":false}',
  norma_get_rule: () => '{"rule_id":"REG-FAC-001"}',
  norma_list_rules: () => '{"status":"active","limit":50}',
  norma_propose_change: () =>
    '{"kind":"create","rule_id":"REG-DESC-001","title":"Descuento máximo","owner":"Ventas","body":"El descuento manual no supera el 15 % del subtotal"}',
  norma_review_proposal: () => '{"proposal_id":"P-0001"}',
  norma_list_proposals: () => '{"status":"pending","limit":20}',
  norma_approve_proposal: (proposalId) =>
    `{"proposal_id":"${proposalId}","approved_by":"Ana Pérez","review_token":"<review_token>","confirm":true}`,
  norma_reject_proposal: (proposalId) =>
    `{"proposal_id":"${proposalId}","rejected_by":"Ana Pérez","review_token":"<review_token>","confirm":true}`,
  norma_check: () => "{}",
};

export function exampleForTool(tool: McpToolName, proposalId = DEFAULT_PROPOSAL_ID): string {
  return TOOL_EXAMPLE_BUILDERS[tool](proposalId);
}
