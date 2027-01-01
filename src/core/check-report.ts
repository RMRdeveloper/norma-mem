import type { NormaError } from "#core/result.ts";
import {
  ERROR_CODES,
  ISSUE_CODES,
  ISSUE_SEVERITY,
  type ErrorParams,
  type IssueCode,
  type IssueSeverity,
} from "#core/types.ts";

export interface CheckIssue {
  readonly code: IssueCode;
  readonly severity: IssueSeverity;
  readonly params: ErrorParams;
  readonly file?: string | undefined;
  readonly line?: number | undefined;
}

export interface CheckStats {
  readonly rules: number;
  readonly active: number;
  readonly deprecated: number;
  readonly proposals: number;
  readonly pending: number;
  readonly ledger_entries: number;
}

export interface CheckReport {
  readonly ok: boolean;
  readonly errors: readonly CheckIssue[];
  readonly warnings: readonly CheckIssue[];
  readonly stats: CheckStats;
}

export interface CheckFileInput {
  readonly name: string;
  readonly relativePath: string;
  readonly content: string;
}

export interface IssueInput {
  readonly code: IssueCode;
  readonly params?: ErrorParams | undefined;
  readonly file?: string | undefined;
  readonly line?: number | undefined;
}

export interface ParseIssueInput {
  readonly error: NormaError;
  readonly fallbackCode: IssueCode;
  readonly file: string;
}

export function makeIssue({ code, params = {}, file, line }: IssueInput): CheckIssue {
  return {
    code,
    severity: ISSUE_SEVERITY[code],
    params,
    ...(file === undefined ? {} : { file }),
    ...(line === undefined ? {} : { line }),
  };
}

function relationIssueCode(error: NormaError): IssueCode | undefined {
  switch (error.code) {
    case ERROR_CODES.invalidRelation:
      return ISSUE_CODES.invalidRelation;
    case ERROR_CODES.brokenRelation:
      return ISSUE_CODES.brokenRelation;
    case ERROR_CODES.selfReferencingRelation:
      return ISSUE_CODES.selfReferencingRelation;
    case ERROR_CODES.duplicateRelation:
      return ISSUE_CODES.duplicateRelation;
    default:
      return undefined;
  }
}

export function makeParseIssue({ error, fallbackCode, file }: ParseIssueInput): CheckIssue {
  return makeIssue({ code: relationIssueCode(error) ?? fallbackCode, params: error.params, file });
}
