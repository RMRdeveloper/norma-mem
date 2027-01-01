import type { RuleStatus } from "#core/types.ts";

export interface ContextMessages {
  readonly title: string;
  readonly taskLine: (task: string) => string;
  readonly sourceLine: (count: number) => string;
  readonly missingRuleHint: string;
  readonly ruleHeading: (id: string, title: string) => string;
  readonly versionLine: (version: number, status: string, owner: string) => string;
  readonly labelsLine: (tags: string, scope: string) => string;
  readonly status: Readonly<Record<RuleStatus, string>>;
  readonly notFoundMessage: string;
}

export interface SearchMessages {
  readonly notFoundMessage: string;
}
