import type { z } from "zod";

import { proposalFileName } from "#core/ids.ts";
import { PROPOSALS_RELATIVE_DIR } from "#core/layout.ts";
import { MCP_TOOL_LIMITS } from "#core/mcp-contract.ts";
import { detectProposalLanguageWarnings, type ProposalLanguageInput } from "#core/proposal-language.ts";
import { computeReviewToken } from "#core/proposal-review-token.ts";
import { createProposal, listProposals, resolveAuthor, reviewProposal } from "#core/proposals.ts";
import type { CreateProposalInput, ReviewProposalResult } from "#core/proposals.ts";
import { ok } from "#core/result.ts";
import type { Proposal } from "#core/types.ts";
import type { McpMessages } from "#i18n/mcp-types.ts";
import { defineTool, type McpToolDefinition } from "#mcp/definition.ts";
import { listProposalsSchemaFor, proposeChangeSchemaFor, reviewProposalSchemaFor } from "#mcp/schemas.ts";
import type { ToolCallContext } from "#mcp/types.ts";
import { proposalSummaryToMcpJson, reviewResultToMcpJson } from "#mcp/views.ts";

type ProposeChangeArgs = z.infer<ReturnType<typeof proposeChangeSchemaFor>>;

function proposeChangeSchema(messages: McpMessages) {
  return proposeChangeSchemaFor(messages.parameters.proposeChange);
}

function languageInput(proposal: Proposal, includeTitle: boolean): ProposalLanguageInput {
  return {
    ...(includeTitle ? { title: proposal.title } : {}),
    body: proposal.body,
    ...(proposal.rationale === undefined ? {} : { rationale: proposal.rationale }),
  };
}

function createdLanguageInput(proposal: Proposal, args: ProposeChangeArgs): ProposalLanguageInput {
  const titleAuthored = proposal.kind === "create" || (proposal.kind === "update" && args.title !== undefined);
  return languageInput(proposal, titleAuthored);
}

function reviewedLanguageInput(reviewed: ReviewProposalResult): ProposalLanguageInput {
  const { proposal, currentRule } = reviewed;
  const inheritedTitle =
    proposal.kind === "deprecate" || (proposal.kind === "update" && currentRule?.title === proposal.title);
  return languageInput(proposal, !inheritedTitle);
}

function createdPayload(context: ToolCallContext, proposal: Proposal, args: ProposeChangeArgs) {
  const warnings = detectProposalLanguageWarnings(createdLanguageInput(proposal, args));
  return {
    kind: "json" as const,
    value: {
      proposal_id: proposal.id,
      status: "pending",
      rule_id: proposal.rule_id,
      kind: proposal.kind,
      file: `${PROPOSALS_RELATIVE_DIR}/${proposalFileName(proposal.id)}`,
      message: context.messages.mcp.propose.created,
      ...(warnings.length === 0 ? {} : { language_warnings: warnings }),
    },
  };
}

function createProposalInput(context: ToolCallContext, args: ProposeChangeArgs): CreateProposalInput {
  const author = args.author ?? resolveAuthor(context.runtime.env);
  if (args.kind === "deprecate") {
    return {
      kind: args.kind,
      ruleId: args.rule_id,
      author,
      ...(args.body === undefined ? {} : { body: args.body }),
      ...(args.rationale === undefined ? {} : { rationale: args.rationale }),
    };
  }
  return {
    kind: args.kind,
    ruleId: args.rule_id,
    ...(args.title === undefined ? {} : { title: args.title }),
    ...(args.body === undefined ? {} : { body: args.body }),
    ...(args.owner === undefined ? {} : { owner: args.owner }),
    ...(args.tags === undefined ? {} : { tags: args.tags }),
    ...(args.scope === undefined ? {} : { scope: args.scope }),
    ...(args.relations === undefined
      ? {}
      : { relations: args.relations.map((relation) => ({ type: relation.type, target: relation.target })) }),
    ...(args.source === undefined ? {} : { source: args.source }),
    ...(args.rationale === undefined ? {} : { rationale: args.rationale }),
    author,
  };
}

export const listProposalsTool: McpToolDefinition = defineTool(
  "norma_list_proposals",
  (messages) => listProposalsSchemaFor(messages.parameters.listProposals),
  (context, args) => {
    const listed = listProposals(context.paths, {
      status: args.status ?? "pending",
      limit: args.limit ?? MCP_TOOL_LIMITS.listProposalsDefault,
    });
    if (!listed.ok) {
      return listed;
    }
    return ok({
      kind: "json",
      value: {
        count: listed.value.total,
        proposals: listed.value.proposals.map((summary) => proposalSummaryToMcpJson(summary)),
      },
    });
  },
);

export const reviewProposalTool: McpToolDefinition = defineTool(
  "norma_review_proposal",
  (messages) => reviewProposalSchemaFor(messages.parameters.reviewProposal),
  (context, args) => {
    const reviewed = reviewProposal(context.paths, {
      proposalId: args.proposal_id,
      diffLabels: {
        fromLabel: context.messages.cli.review.currentLabel,
        toLabel: context.messages.cli.review.proposedLabel,
      },
    });
    if (!reviewed.ok) {
      return reviewed;
    }
    const warnings = detectProposalLanguageWarnings(reviewedLanguageInput(reviewed.value));
    const nextSteps =
      warnings.length === 0
        ? context.messages.mcp.review.nextSteps
        : [...context.messages.mcp.review.nextSteps, context.messages.mcp.review.languageNextStep];
    const reviewToken = computeReviewToken({
      proposal: reviewed.value.proposal,
      currentRule: reviewed.value.currentRule ?? null,
    });
    return ok({
      kind: "json",
      value: reviewResultToMcpJson(reviewed.value, reviewToken, nextSteps, warnings),
    });
  },
);

export const proposeChangeTool: McpToolDefinition = defineTool(
  "norma_propose_change",
  proposeChangeSchema,
  (context, args) => {
    const created = createProposal(context.paths, createProposalInput(context, args), context.runtime.deps);
    if (!created.ok) {
      return created;
    }
    return ok(createdPayload(context, created.value, args));
  },
);
