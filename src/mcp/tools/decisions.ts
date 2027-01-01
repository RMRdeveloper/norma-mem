import type { ApproveProposalResult, RejectProposalResult } from "#core/proposals-types.ts";
import { approveProposal, rejectProposal, reviewProposal } from "#core/proposals.ts";
import { NormaError, ok } from "#core/result.ts";
import { ERROR_CODES, type ProposalKind } from "#core/types.ts";
import { defineTool, type McpToolDefinition } from "#mcp/definition.ts";
import { approveProposalSchema, rejectProposalSchema } from "#mcp/schemas.ts";
import type { ToolCallContext, ToolPayload } from "#mcp/types.ts";

function confirmationRequiredError(): NormaError {
  return new NormaError(ERROR_CODES.confirmationRequired);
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
  "approve_proposal",
  approveProposalSchema,
  (context, args) => {
    if (args.confirm !== true) {
      return { ok: false, error: confirmationRequiredError() };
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
  "reject_proposal",
  rejectProposalSchema,
  (context, args) => {
    if (args.confirm !== true) {
      return { ok: false, error: confirmationRequiredError() };
    }
    const rejected = rejectProposal(
      context.paths,
      {
        proposalId: args.proposal_id,
        by: args.rejected_by,
        ...(args.reason === undefined ? {} : { reason: args.reason }),
      },
      context.runtime.deps,
    );
    if (!rejected.ok) {
      return rejected;
    }
    return ok(rejectedPayload(context, rejected.value));
  },
);
