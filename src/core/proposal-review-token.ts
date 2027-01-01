import { sha256Hex } from "#core/ledger.ts";
import { proposalToMarkdown } from "#core/proposal-format.ts";
import { ruleSha256 } from "#core/rule-build.ts";
import type { Proposal, Rule } from "#core/types.ts";

export interface ReviewTokenInput {
  readonly proposal: Proposal;
  readonly currentRule: Rule | null;
}

function currentRuleState(rule: Rule | null): string {
  if (rule === null) {
    return "rule:none";
  }
  return `rule:${rule.id}:${rule.version}:${ruleSha256(rule)}`;
}

export function computeReviewToken({ proposal, currentRule }: ReviewTokenInput): string {
  return sha256Hex(`proposal:\n${proposalToMarkdown(proposal)}\n${currentRuleState(currentRule)}`);
}
