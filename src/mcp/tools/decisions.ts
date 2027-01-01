import type { McpToolName } from "#core/mcp-contract.ts";
import type { ApproveProposalResult, RejectProposalResult } from "#core/proposals-types.ts";
import { approveProposal, rejectProposal, reviewProposal } from "#core/proposals.ts";
import { NormaError, ok } from "#core/result.ts";
import { ERROR_CODES, type ProposalKind } from "#core/types.ts";
import { defineTool, type McpToolDefinition } from "#mcp/definition.ts";
import { exampleForTool } from "#mcp/errors.ts";
import { approveProposalSchemaFor, rejectProposalSchemaFor } from "#mcp/schemas.ts";
import type { ToolCallContext, ToolPayload } from "#mcp/types.ts";

function confirmationRequiredError(tool: McpToolName, proposalId: string): NormaError {
  return new NormaError(ERROR_CODES.confirmationRequired, {
    tool,
    example: exampleForTool(tool, proposalId),
  });
}

function approvedPayload(context: ToolCallContext, outcome: ApproveProposalResult, kind: ProposalKind): ToolPayload {
  return {
    kind: "json",
    value: {
      proposal_id: outcome.proposalId,
      status: outcome.status,
      rule_id: outcome.ruleId,
      rule_version: outcome.ruleVersion,
      file: outcome.file,
      ledger_seq: outcome.ledgerSeq,
      message: context.messages.mcp.approve.done({
        kind,
        ruleId: outcome.ruleId,
        ruleVersion: outcome.ruleVersion,
        ledgerSeq: outcome.ledgerSeq,
      }),
    },
  };
}

function rejectedPayload(context: ToolCallContext, outcome: RejectProposalResult): ToolPayload {
  return {
    kind: "json",
    value: {
      proposal_id: outcome.proposalId,
      status: outcome.status,
      rule_id: outcome.ruleId,
      ledger_seq: outcome.ledgerSeq,
      message: context.messages.mcp.reject.done(outcome.proposalId, outcome.ledgerSeq),
    },
  };
}

export const approveProposalTool: McpToolDefinition = defineTool(
  "norma_approve_proposal",
  (messages) => approveProposalSchemaFor(messages.parameters.approveProposal),
  (context, args) => {
    if (args.confirm !== true) {
      return { ok: false, error: confirmationRequiredError("norma_approve_proposal", args.proposal_id) };
    }
    const reviewed = reviewProposal(context.paths, { proposalId: args.proposal_id });
    if (!reviewed.ok) {
      return reviewed;
    }
    const approved = approveProposal(
      context.paths,
      {
        proposalId: args.proposal_id,
        by: args.approved_by,
        ...(args.note === undefined ? {} : { note: args.note }),
        reviewToken: args.review_token,
      },
      context.runtime.deps,
    );
    if (!approved.ok) {
      return approved;
    }
    return ok(approvedPayload(context, approved.value, reviewed.value.proposal.kind));
  },
);

export const rejectProposalTool: McpToolDefinition = defineTool(
  "norma_reject_proposal",
  (messages) => rejectProposalSchemaFor(messages.parameters.rejectProposal),
  (context, args) => {
    if (args.confirm !== true) {
      return { ok: false, error: confirmationRequiredError("norma_reject_proposal", args.proposal_id) };
    }
    const rejected = rejectProposal(
      context.paths,
      {
        proposalId: args.proposal_id,
        by: args.rejected_by,
        ...(args.reason === undefined ? {} : { reason: args.reason }),
        reviewToken: args.review_token,
      },
      context.runtime.deps,
    );
    if (!rejected.ok) {
      return rejected;
    }
    return ok(rejectedPayload(context, rejected.value));
  },
);
