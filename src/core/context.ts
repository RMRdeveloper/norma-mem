import type { ContextMessages } from "#core/messages.ts";
import type { Result } from "#core/result.ts";
import { DEFAULT_SEARCH_LIMIT, searchRules } from "#core/search.ts";
import { loadReadableSnapshot } from "#core/snapshot.ts";
import type { Rule, WorkspacePaths } from "#core/types.ts";

export const DEFAULT_CONTEXT_LIMIT = DEFAULT_SEARCH_LIMIT;

const EMPTY_LIST_PLACEHOLDER = "—";

export interface ContextHit {
  readonly rule: Rule;
  readonly score: number;
  readonly path: string;
}

export interface ContextResult {
  readonly task: string;
  readonly results: readonly ContextHit[];
  readonly notFound: boolean;
  readonly markdown: string;
}

export interface ContextSelectionInput {
  readonly rules: readonly Rule[];
  readonly task: string;
  readonly limit?: number | undefined;
}

export interface ContextRenderInput {
  readonly task: string;
  readonly results: readonly ContextHit[];
  readonly messages: ContextMessages;
}

export interface ContextFromRulesInput extends ContextSelectionInput {
  readonly messages: ContextMessages;
}

export interface ContextRequest {
  readonly task: string;
  readonly limit?: number | undefined;
  readonly messages: ContextMessages;
}

interface ContextSectionInput {
  readonly hit: ContextHit;
  readonly messages: ContextMessages;
}

function formatLabels(labels: readonly string[]): string {
  return labels.length === 0 ? EMPTY_LIST_PLACEHOLDER : labels.join(", ");
}

function renderContextSection({ hit, messages }: ContextSectionInput): string {
  const status = messages.status[hit.rule.status];
  const lines = [
    messages.ruleHeading(hit.rule.id, hit.rule.title),
    messages.versionLine(hit.rule.version, status, hit.rule.owner),
    messages.labelsLine(formatLabels(hit.rule.tags), formatLabels(hit.rule.scope)),
    "",
    hit.rule.body,
  ];
  return lines.join("\n");
}

export function selectContextRules({ rules, task, limit }: ContextSelectionInput): readonly ContextHit[] {
  const hits = searchRules(rules, task, {
    limit: limit ?? DEFAULT_CONTEXT_LIMIT,
    includeDeprecated: false,
  });
  return hits.map((hit) => ({ rule: hit.rule, score: hit.score, path: hit.path }));
}

export function renderContextMarkdown({ task, results, messages }: ContextRenderInput): string {
  if (results.length === 0) {
    return `${messages.title}\n\n${messages.taskLine(task)}\n\n${messages.notFoundMessage}`;
  }
  const header = [
    messages.title,
    "",
    messages.taskLine(task),
    messages.sourceLine(results.length),
    "",
    messages.missingRuleHint,
  ];
  const sections = results.map((hit) => renderContextSection({ hit, messages }));
  return [...header, "", sections.join("\n\n")].join("\n");
}

export function buildContextFromRules({ rules, task, limit, messages }: ContextFromRulesInput): ContextResult {
  const results = selectContextRules({ rules, task, limit });
  const markdown = renderContextMarkdown({ task, results, messages });
  return { task, results, notFound: results.length === 0, markdown };
}

export function buildContext(paths: WorkspacePaths, { task, limit, messages }: ContextRequest): Result<ContextResult> {
  const snapshot = loadReadableSnapshot(paths);
  if (!snapshot.ok) {
    return snapshot;
  }
  return { ok: true, value: buildContextFromRules({ rules: snapshot.value.rules, task, limit, messages }) };
}
