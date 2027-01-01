import { ruleRelativePath } from "#core/ids.ts";
import type { ProposalSummary, ReviewProposalResult } from "#core/proposals-types.ts";
import type { SearchHit } from "#core/search.ts";
import type { Proposal, Rule } from "#core/types.ts";
import type {
  CliListRuleView,
  CliProposalDetailView,
  CliProposalSummaryView,
  CliRuleView,
  CliSearchHitView,
} from "#i18n/types.ts";

function relationsToJson(rule: Rule | Proposal): readonly { readonly type: string; readonly target: string }[] {
  return (rule.relations ?? []).map((relation) => ({ type: relation.type, target: relation.target }));
}

function relationsToStrings(
  relations: readonly { readonly type: string; readonly target: string }[],
): readonly string[] {
  return relations.map((relation) => `${relation.type}:${relation.target}`);
}

export function ruleToJson(rule: Rule) {
  return {
    id: rule.id,
    title: rule.title,
    status: rule.status,
    version: rule.version,
    owner: rule.owner,
    tags: [...rule.tags],
    scope: [...rule.scope],
    relations: relationsToJson(rule),
    source: rule.source ?? null,
    updated_at: rule.updated_at,
    approved_by: rule.approved_by,
    body: rule.body,
    path: ruleRelativePath(rule.id),
  };
}

export function ruleToView(rule: Rule): CliRuleView {
  return {
    id: rule.id,
    title: rule.title,
    status: rule.status,
    version: rule.version,
    owner: rule.owner,
    tags: rule.tags,
    scope: rule.scope,
    relations: relationsToStrings(rule.relations),
    source: rule.source,
    updatedAt: rule.updated_at,
    approvedBy: rule.approved_by,
    path: ruleRelativePath(rule.id),
    body: rule.body,
  };
}

export function ruleSummaryJson(rule: Rule) {
  return {
    id: rule.id,
    title: rule.title,
    status: rule.status,
    version: rule.version,
    owner: rule.owner,
    tags: [...rule.tags],
    scope: [...rule.scope],
    updated_at: rule.updated_at,
  };
}

export function ruleListView(rule: Rule): CliListRuleView {
  return {
    id: rule.id,
    version: rule.version,
    status: rule.status,
    title: rule.title,
    owner: rule.owner,
  };
}

export function searchHitToJson(hit: SearchHit) {
  return {
    id: hit.rule.id,
    title: hit.rule.title,
    version: hit.rule.version,
    status: hit.rule.status,
    owner: hit.rule.owner,
    tags: [...hit.rule.tags],
    scope: [...hit.rule.scope],
    score: hit.score,
    snippet: hit.snippet,
    path: hit.path,
  };
}

export function searchHitToView(hit: SearchHit, formattedScore: string): CliSearchHitView {
  return {
    id: hit.rule.id,
    version: hit.rule.version,
    status: hit.rule.status,
    title: hit.rule.title,
    score: formattedScore,
    snippet: hit.snippet,
  };
}

export function proposalSummaryToJson(summary: ProposalSummary) {
  return {
    id: summary.id,
    kind: summary.kind,
    status: summary.status,
    rule_id: summary.ruleId,
    title: summary.title,
    author: summary.author,
    created_at: summary.createdAt,
    ...(summary.decidedBy === undefined ? {} : { decided_by: summary.decidedBy }),
    ...(summary.decidedAt === undefined ? {} : { decided_at: summary.decidedAt }),
    ...(summary.decisionNote === undefined ? {} : { decision_note: summary.decisionNote }),
  };
}

export function proposalSummaryToView(summary: ProposalSummary): CliProposalSummaryView {
  return {
    id: summary.id,
    kind: summary.kind,
    status: summary.status,
    ruleId: summary.ruleId,
    title: summary.title,
    author: summary.author,
    createdAt: summary.createdAt,
  };
}

export function proposalToJson(proposal: Proposal) {
  return {
    id: proposal.id,
    kind: proposal.kind,
    status: proposal.status,
    rule_id: proposal.rule_id,
    title: proposal.title,
    author: proposal.author,
    created_at: proposal.created_at,
    ...(proposal.owner === undefined ? {} : { owner: proposal.owner }),
    ...(proposal.tags === undefined ? {} : { tags: [...proposal.tags] }),
    ...(proposal.scope === undefined ? {} : { scope: [...proposal.scope] }),
    ...(proposal.relations === undefined ? {} : { relations: relationsToJson(proposal) }),
    ...(proposal.source === undefined ? {} : { source: proposal.source }),
    ...(proposal.rationale === undefined ? {} : { rationale: proposal.rationale }),
    ...(proposal.decided_by === undefined ? {} : { decided_by: proposal.decided_by }),
    ...(proposal.decided_at === undefined ? {} : { decided_at: proposal.decided_at }),
    ...(proposal.decision_note === undefined ? {} : { decision_note: proposal.decision_note }),
    body: proposal.body,
  };
}

export function reviewResultToJson(review: ReviewProposalResult) {
  return {
    ...proposalToJson(review.proposal),
    ...(review.currentBody === undefined ? {} : { current_body: review.currentBody }),
    ...(review.diff === undefined ? {} : { diff: review.diff }),
  };
}

export function reviewResultToView(review: ReviewProposalResult): CliProposalDetailView {
  const proposal = review.proposal;
  return {
    id: proposal.id,
    kind: proposal.kind,
    status: proposal.status,
    ruleId: proposal.rule_id,
    title: proposal.title,
    author: proposal.author,
    createdAt: proposal.created_at,
    ...(proposal.owner === undefined ? {} : { owner: proposal.owner }),
    ...(proposal.tags === undefined ? {} : { tags: proposal.tags }),
    ...(proposal.scope === undefined ? {} : { scope: proposal.scope }),
    ...(proposal.relations === undefined ? {} : { relations: relationsToStrings(proposal.relations) }),
    ...(proposal.source === undefined ? {} : { source: proposal.source }),
    ...(proposal.rationale === undefined ? {} : { rationale: proposal.rationale }),
    ...(proposal.decided_by === undefined ? {} : { decidedBy: proposal.decided_by }),
    ...(proposal.decided_at === undefined ? {} : { decidedAt: proposal.decided_at }),
    ...(proposal.decision_note === undefined ? {} : { decisionNote: proposal.decision_note }),
    body: proposal.body,
    ...(review.currentRule === undefined
      ? {}
      : { currentRule: { version: review.currentRule.version, status: review.currentRule.status } }),
    ...(review.diff === undefined ? {} : { diff: review.diff }),
  };
}
