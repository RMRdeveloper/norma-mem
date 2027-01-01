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
    readonly proposeChange: McpProposeChangeFieldMessages;
  };
  readonly approve: {
    readonly done: (view: McpApproveDoneView) => string;
  };
  readonly reject: {
    readonly done: (proposalId: string, ledgerSeq: number) => string;
  };
}
