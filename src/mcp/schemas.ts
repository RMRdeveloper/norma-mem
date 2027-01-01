import { z } from "zod";

import { MCP_TOOL_LIMITS } from "#core/mcp-contract.ts";
import {
  LIMITS,
  PROPOSAL_KINDS,
  PROPOSAL_STATUSES,
  RELATION_TYPES,
  RULE_STATUSES,
  SUPPORTED_LOCALES,
} from "#core/types.ts";
import type {
  McpApproveProposalParameterMessages,
  McpContextParameterMessages,
  McpGetRuleParameterMessages,
  McpInitProjectParameterMessages,
  McpListProposalsParameterMessages,
  McpListRulesParameterMessages,
  McpProposeChangeFieldMessages,
  McpRejectProposalParameterMessages,
  McpReviewProposalParameterMessages,
  McpSearchRulesParameterMessages,
} from "#i18n/mcp-types.ts";

const RULE_ID_PATTERN = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u;
const PROPOSAL_ID_PATTERN = /^P-\d{4,}$/u;
const REVIEW_TOKEN_PATTERN = /^[0-9a-f]{64}$/u;
const MAX_QUERY_TEXT_LENGTH = 500;
const MAX_PROPOSAL_ID_LENGTH = 64;
const ALL_STATUS = "all";

export function initProjectSchemaFor(fields: McpInitProjectParameterMessages) {
  return z.strictObject({
    agents: z.boolean().optional().describe(fields.agents),
    locale: z.enum(SUPPORTED_LOCALES).optional().describe(fields.locale),
  });
}

export function contextSchemaFor(fields: McpContextParameterMessages) {
  return z.strictObject({
    task: z.string().min(1).max(MAX_QUERY_TEXT_LENGTH).describe(fields.task),
    limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.contextMax).optional().describe(fields.limit),
  });
}

export function searchSchemaFor(fields: McpSearchRulesParameterMessages) {
  return z.strictObject({
    query: z.string().min(1).max(MAX_QUERY_TEXT_LENGTH).describe(fields.query),
    limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.searchMax).optional().describe(fields.limit),
    include_deprecated: z.boolean().optional().describe(fields.includeDeprecated),
  });
}

export function getSchemaFor(fields: McpGetRuleParameterMessages) {
  return z.strictObject({
    rule_id: z.string().min(1).max(LIMITS.maxRuleIdLength).regex(RULE_ID_PATTERN).describe(fields.ruleId),
  });
}

export function listRulesSchemaFor(fields: McpListRulesParameterMessages) {
  return z.strictObject({
    status: z
      .enum([...RULE_STATUSES, ALL_STATUS])
      .optional()
      .describe(fields.status),
    limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.listRulesMax).optional().describe(fields.limit),
  });
}

export function listProposalsSchemaFor(fields: McpListProposalsParameterMessages) {
  return z.strictObject({
    status: z
      .enum([...PROPOSAL_STATUSES, ALL_STATUS])
      .optional()
      .describe(fields.status),
    limit: z.number().int().min(1).max(MCP_TOOL_LIMITS.listProposalsMax).optional().describe(fields.limit),
  });
}

export function reviewProposalSchemaFor(fields: McpReviewProposalParameterMessages) {
  return z.strictObject({
    proposal_id: z.string().min(1).max(MAX_PROPOSAL_ID_LENGTH).regex(PROPOSAL_ID_PATTERN).describe(fields.proposalId),
  });
}

export function proposeChangeSchemaFor(fields: McpProposeChangeFieldMessages) {
  const relationSchema = z.strictObject({
    type: z.enum(RELATION_TYPES).describe(fields.relationType),
    target: z.string().min(1).max(LIMITS.maxTargetLength).regex(RULE_ID_PATTERN).describe(fields.relationTarget),
  });
  return z.strictObject({
    kind: z.enum(PROPOSAL_KINDS).describe(fields.kind),
    rule_id: z.string().min(1).max(LIMITS.maxRuleIdLength).regex(RULE_ID_PATTERN).describe(fields.ruleId),
    title: z.string().max(LIMITS.maxTitleLength).optional().describe(fields.title),
    body: z.string().max(LIMITS.maxBodyLength).optional().describe(fields.body),
    owner: z.string().max(LIMITS.maxOwnerLength).optional().describe(fields.owner),
    tags: z.array(z.string().max(LIMITS.maxLabelLength)).max(LIMITS.maxTags).optional().describe(fields.tags),
    scope: z.array(z.string().max(LIMITS.maxLabelLength)).max(LIMITS.maxScope).optional().describe(fields.scope),
    relations: z.array(relationSchema).max(LIMITS.maxRelations).optional().describe(fields.relations),
    source: z.string().max(LIMITS.maxSourceLength).optional().describe(fields.source),
    rationale: z.string().max(LIMITS.maxRationaleLength).optional().describe(fields.rationale),
    author: z.string().max(LIMITS.maxAuthorLength).optional().describe(fields.author),
  });
}

export type ProposeChangeSchema = ReturnType<typeof proposeChangeSchemaFor>;

export function approveProposalSchemaFor(fields: McpApproveProposalParameterMessages) {
  return z.strictObject({
    proposal_id: z.string().min(1).max(MAX_PROPOSAL_ID_LENGTH).regex(PROPOSAL_ID_PATTERN).describe(fields.proposalId),
    approved_by: z.string().min(1).max(LIMITS.maxApprovedByLength).describe(fields.approvedBy),
    review_token: z.string().regex(REVIEW_TOKEN_PATTERN).describe(fields.reviewToken),
    confirm: z.literal(true).describe(fields.confirm),
    note: z.string().max(LIMITS.maxDecisionNoteLength).optional().describe(fields.note),
  });
}

export function rejectProposalSchemaFor(fields: McpRejectProposalParameterMessages) {
  return z.strictObject({
    proposal_id: z.string().min(1).max(MAX_PROPOSAL_ID_LENGTH).regex(PROPOSAL_ID_PATTERN).describe(fields.proposalId),
    rejected_by: z.string().min(1).max(LIMITS.maxApprovedByLength).describe(fields.rejectedBy),
    review_token: z.string().regex(REVIEW_TOKEN_PATTERN).describe(fields.reviewToken),
    confirm: z.literal(true).describe(fields.confirm),
    reason: z.string().max(LIMITS.maxDecisionNoteLength).optional().describe(fields.reason),
  });
}

export const checkSchema = z.strictObject({});

export function schemaToJsonSchema(schema: z.ZodType) {
  const json = z.toJSONSchema(schema, { io: "input" });
  const result: Record<string, unknown> = { ...json };
  delete result["$schema"];
  return result;
}
