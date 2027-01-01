import type { McpToolName } from "#core/mcp-contract.ts";
import type { ProposalKind } from "#core/types.ts";

export interface McpToolMessages {
  readonly title: string;
  readonly description: string;
}

export interface McpProposeChangeFieldMessages {
  readonly kind: string;
  readonly ruleId: string;
  readonly title: string;
  readonly body: string;
  readonly owner: string;
  readonly tags: string;
  readonly scope: string;
  readonly relations: string;
  readonly relationType: string;
  readonly relationTarget: string;
  readonly source: string;
  readonly rationale: string;
  readonly author: string;
}

export interface McpInitProjectParameterMessages {
  readonly agents: string;
  readonly locale: string;
}

export interface McpContextParameterMessages {
  readonly task: string;
  readonly limit: string;
}

export interface McpSearchRulesParameterMessages {
  readonly query: string;
  readonly limit: string;
  readonly includeDeprecated: string;
}

export interface McpGetRuleParameterMessages {
  readonly ruleId: string;
}

export interface McpListRulesParameterMessages {
  readonly status: string;
  readonly limit: string;
}

export interface McpReviewProposalParameterMessages {
  readonly proposalId: string;
}

export interface McpListProposalsParameterMessages {
  readonly status: string;
  readonly limit: string;
}

export interface McpApproveProposalParameterMessages {
  readonly proposalId: string;
  readonly approvedBy: string;
  readonly reviewToken: string;
  readonly confirm: string;
  readonly note: string;
}

export interface McpRejectProposalParameterMessages {
  readonly proposalId: string;
  readonly rejectedBy: string;
  readonly reviewToken: string;
  readonly confirm: string;
  readonly reason: string;
}

export interface McpApproveDoneView {
  readonly kind: ProposalKind;
  readonly ruleId: string;
  readonly ruleVersion: number;
  readonly ledgerSeq: number;
}

export interface McpMessages {
  readonly instructions: string;
  readonly tools: Readonly<Record<McpToolName, McpToolMessages>>;
  readonly init: {
    readonly message: string;
  };
  readonly propose: {
    readonly created: string;
  };
  readonly review: {
    readonly nextSteps: readonly string[];
    readonly languageNextStep: string;
  };
  readonly parameters: {
    readonly initProject: McpInitProjectParameterMessages;
    readonly context: McpContextParameterMessages;
    readonly searchParameters: McpSearchRulesParameterMessages;
    readonly getRule: McpGetRuleParameterMessages;
    readonly listRules: McpListRulesParameterMessages;
    readonly proposeChange: McpProposeChangeFieldMessages;
    readonly reviewProposal: McpReviewProposalParameterMessages;
    readonly listProposals: McpListProposalsParameterMessages;
    readonly approveProposal: McpApproveProposalParameterMessages;
    readonly rejectProposal: McpRejectProposalParameterMessages;
  };
  readonly approve: {
    readonly done: (view: McpApproveDoneView) => string;
  };
  readonly reject: {
    readonly done: (proposalId: string, ledgerSeq: number) => string;
  };
}
