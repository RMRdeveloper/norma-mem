import { listOrDash, statusLabel } from "#i18n/en-US-cli-format.ts";
import type { CliProposalDetailView, CliReviewMessages, CliReviewRuleView } from "#i18n/types.ts";

function optionalLine(label: string, value: string | undefined): readonly string[] {
  if (value === undefined || value === "") {
    return [];
  }
  return [`${label}: ${value}`];
}

function listLine(label: string, items: readonly string[] | undefined): readonly string[] {
  if (items === undefined) {
    return [];
  }
  return [`${label}: ${listOrDash(items)}`];
}

function currentRuleLine(rule: CliReviewRuleView | undefined): readonly string[] {
  if (rule === undefined) {
    return [];
  }
  return [`Current rule state: v${rule.version} · ${statusLabel(rule.status)}`];
}

function bodySection(kind: string, body: string): readonly string[] {
  if (kind === "create") {
    return ["New rule body:", body];
  }
  if (kind === "update") {
    return ["Proposed body:", body];
  }
  if (kind === "deprecate") {
    return ["Deprecation reason:", body.trim() === "" ? "—" : body];
  }
  return [body];
}

function decisionLines(view: CliProposalDetailView): readonly string[] {
  if (view.status === "pending") {
    return [];
  }
  return [
    ...optionalLine("Decided by", view.decidedBy),
    ...optionalLine("Decided at", view.decidedAt),
    ...optionalLine("Note", view.decisionNote),
  ];
}

function pendingHints(view: CliProposalDetailView): readonly string[] {
  if (view.status !== "pending") {
    return [];
  }
  return [
    `To approve: norma approve ${view.id} --by "<name>"`,
    `To reject: norma reject ${view.id} --by "<name>" --reason "<reason>"`,
  ];
}

function renderDetail(view: CliProposalDetailView): string {
  const header = [
    `Proposal ${view.id} (${view.kind}, ${view.status})`,
    `Rule: ${view.ruleId}`,
    `Title: ${view.title}`,
    `Author: ${view.author}`,
    `Created: ${view.createdAt}`,
  ];
  const metadata = [
    ...optionalLine("Owner", view.owner),
    ...listLine("Tags", view.tags),
    ...listLine("Scope", view.scope),
    ...listLine("Relations", view.relations),
    ...optionalLine("Source", view.source),
    ...optionalLine("Rationale", view.rationale),
    ...currentRuleLine(view.currentRule),
  ];
  const body = bodySection(view.kind, view.body);
  const diff = view.diff === undefined ? [] : ["Diff:", view.diff];
  const sections = [header, metadata, body, diff, decisionLines(view), pendingHints(view)];
  return sections
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join("\n"))
    .join("\n\n");
}

export const enUSCliReview: CliReviewMessages = {
  currentLabel: "current",
  proposedLabel: "proposed",
  empty: "No proposals to show.",
  summaryLine: ({ id, kind, status, ruleId, title, author, createdAt }) =>
    `${id}  ${kind}  ${status}  ${ruleId}  ${title} — ${author} · ${createdAt}`,
  detail: renderDetail,
};
