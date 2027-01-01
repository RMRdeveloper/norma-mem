import type { CheckIssue } from "#core/check-report.ts";
import type { CheckReport } from "#core/check.ts";
import { ruleRelativePath } from "#core/ids.ts";
import type { ProposalLanguageWarning } from "#core/proposal-language.ts";
import type { ProposalSummary, ReviewProposalResult } from "#core/proposals-types.ts";
import type { SearchHit } from "#core/search.ts";
import type { Proposal, Rule } from "#core/types.ts";
import { formatIssueMessage, type Locale } from "#i18n/index.ts";

function relationsToJson(relations: readonly { readonly type: string; readonly target: string }[]) {
  return relations.map((relation) => ({ type: relation.type, target: relation.target }));
}

export function ruleToMcpJson(rule: Rule) {
  return {
    meta: {
      id: rule.id,
      title: rule.title,
      status: rule.status,
      version: rule.version,
      owner: rule.owner,
      tags: [...rule.tags],
      scope: [...rule.scope],
      relations: relationsToJson(rule.relations),
      source: rule.source ?? null,
      updated_at: rule.updated_at,
      approved_by: rule.approved_by,
    },
    body: rule.body,
    path: ruleRelativePath(rule.id),
  };
}

export function ruleSummaryToMcpJson(rule: Rule) {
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

export function searchHitToMcpJson(hit: SearchHit) {
  return {
    id: hit.rule.id,
    title: hit.rule.title,
    version: hit.rule.version,
    status: hit.rule.status,
    owner: hit.rule.owner,
    score: hit.score,
    snippet: hit.snippet,
    path: hit.path,
  };
}

export function proposalSummaryToMcpJson(summary: ProposalSummary) {
  return {
    proposal_id: summary.id,
    kind: summary.kind,
    status: summary.status,
    rule_id: summary.ruleId,
    title: summary.title,
    author: summary.author,
    created_at: summary.createdAt,
    ...(summary.decidedBy === undefined ? {} : { decided_by: summary.decidedBy }),
    ...(summary.decisionNote === undefined ? {} : { decision_note: summary.decisionNote }),
  };
}

export function proposalToMcpJson(proposal: Proposal) {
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
    ...(proposal.relations === undefined ? {} : { relations: relationsToJson(proposal.relations) }),
    ...(proposal.source === undefined ? {} : { source: proposal.source }),
    ...(proposal.rationale === undefined ? {} : { rationale: proposal.rationale }),
    ...(proposal.decided_by === undefined ? {} : { decided_by: proposal.decided_by }),
    ...(proposal.decided_at === undefined ? {} : { decided_at: proposal.decided_at }),
    ...(proposal.decision_note === undefined ? {} : { decision_note: proposal.decision_note }),
    body: proposal.body,
  };
}

export function reviewResultToMcpJson(
  review: ReviewProposalResult,
  reviewToken: string,
  nextSteps: readonly string[],
  languageWarnings: readonly ProposalLanguageWarning[] = [],
) {
  return {
    proposal: proposalToMcpJson(review.proposal),
    review_token: reviewToken,
    ...(review.currentRule === undefined
      ? {}
      : {
          current_rule: {
            id: review.currentRule.id,
            version: review.currentRule.version,
            status: review.currentRule.status,
            body: review.currentRule.body,
          },
        }),
    ...(review.diff === undefined ? {} : { diff: review.diff }),
    ...(languageWarnings.length === 0 ? {} : { language_warnings: languageWarnings }),
    next_steps: [...nextSteps],
  };
}

function issueToMcpJson(locale: Locale, issue: CheckIssue) {
  return {
    code: issue.code,
    message: formatIssueMessage(locale, issue),
    ...(issue.file === undefined ? {} : { file: issue.file }),
  };
}

export function checkReportToMcpJson(locale: Locale, report: CheckReport) {
  return {
    ok: report.ok,
    errors: report.errors.map((issue) => issueToMcpJson(locale, issue)),
    warnings: report.warnings.map((issue) => issueToMcpJson(locale, issue)),
    stats: { ...report.stats },
  };
}
