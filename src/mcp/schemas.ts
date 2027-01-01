import { z } from "zod";

import { MCP_TOOL_LIMITS } from "#core/mcp-contract.ts";
import { PROPOSAL_KINDS, PROPOSAL_STATUSES, RELATION_TYPES, RULE_STATUSES, SUPPORTED_LOCALES } from "#core/types.ts";
import type { McpProposeChangeFieldMessages } from "#i18n/mcp-types.ts";

export const initProjectSchema = z.object({
  agents: z.boolean().optional(),
  locale: z.enum(SUPPORTED_LOCALES).optional(),
});

export const contextSchema = z.object({
  task: z.string(),
  limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.contextMax).optional(),
});

export const searchSchema = z.object({
  query: z.string(),
  limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.searchMax).optional(),
  include_deprecated: z.boolean().optional(),
});

export const getSchema = z.object({
  id: z.string(),
});

export const listRulesSchema = z.object({
  status: z.enum([...RULE_STATUSES, "all"]).optional(),
  limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.listRulesMax).optional(),
});

export const listProposalsSchema = z.object({
  status: z.enum([...PROPOSAL_STATUSES, "all"]).optional(),
  limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.listProposalsMax).optional(),
});

export const reviewProposalSchema = z.object({
  proposal_id: z.string(),
});

export function proposeChangeSchemaFor(fields: McpProposeChangeFieldMessages) {
  const relationSchema = z.object({
    type: z.enum(RELATION_TYPES).describe(fields.relationType),
    target: z.string().describe(fields.relationTarget),
  });
  return z.object({
    kind: z.enum(PROPOSAL_KINDS).describe(fields.kind),
    rule_id: z.string().describe(fields.ruleId),
    title: z.string().optional().describe(fields.title),
    body: z.string().optional().describe(fields.body),
    owner: z.string().optional().describe(fields.owner),
    tags: z.array(z.string()).optional().describe(fields.tags),
    scope: z.array(z.string()).optional().describe(fields.scope),
    relations: z.array(relationSchema).optional().describe(fields.relations),
    source: z.string().optional().describe(fields.source),
    rationale: z.string().optional().describe(fields.rationale),
    author: z.string().optional().describe(fields.author),
  });
}

export type ProposeChangeSchema = ReturnType<typeof proposeChangeSchemaFor>;

export const approveProposalSchema = z.object({
  proposal_id: z.string(),
  approved_by: z.string(),
  confirm: z.boolean().optional(),
  note: z.string().optional(),
});

export const rejectProposalSchema = z.object({
  proposal_id: z.string(),
  rejected_by: z.string(),
  reason: z.string().optional(),
  confirm: z.boolean().optional(),
});

export const checkSchema = z.object({});

export function schemaToJsonSchema(schema: z.ZodType) {
  return z.toJSONSchema(schema, { io: "input" });
}
