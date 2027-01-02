import { environmentError } from "./errors.ts";
import type { IntegrityIssueExpectation } from "./types.ts";

export function resolveRefTemplates(text: string, refs: Readonly<Record<string, string>>, caseId: string): string {
  return text.replaceAll(/\{\{ref:([^}]+)\}\}/gu, (_match, name: string) => {
    const resolved = refs[name];
    if (resolved === undefined) {
      throw environmentError("integrity_missing_ref", `Missing resolved ref ${name} in case ${caseId}`);
    }
    return resolved;
  });
}

export function resolveExpectedIssues(
  issues: readonly IntegrityIssueExpectation[],
  refs: Readonly<Record<string, string>>,
  caseId: string,
): readonly IntegrityIssueExpectation[] {
  return issues.map((issue) =>
    issue.file === undefined ? issue : { ...issue, file: resolveRefTemplates(issue.file, refs, caseId) },
  );
}

export function extractRefTemplateNames(text: string): readonly string[] {
  return [...text.matchAll(/\{\{ref:([^}]+)\}\}/gu)].map((match) => match[1] ?? "");
}
