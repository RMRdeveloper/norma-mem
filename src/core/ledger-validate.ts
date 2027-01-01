import { parseProposalId, parseRuleId } from "#core/ids.ts";
import {
  APPROVAL_FIELDS,
  KNOWN_FIELDS,
  LEDGER_ACTIONS,
  LEDGER_ACTION_VALUES,
  LEDGER_FIELDS,
  OPTIONAL_FIELDS,
  PAYLOAD_FIELDS,
  computeLedgerHash,
  type LedgerAction,
  type LedgerEntry,
  type LedgerEntryFields,
  type LedgerEntryInput,
  type LedgerField,
  type LedgerIssueDraft,
} from "#core/ledger-format.ts";
import { err, NormaError, ok, type Result } from "#core/result.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  ISSUE_CODES,
  PROPOSAL_KINDS,
  VALIDATION_REASONS,
  type ProposalKind,
} from "#core/types.ts";
import { fieldError, isRecord, isValidUtcTimestamp, optionalField } from "#core/validation.ts";

const HEX64_PATTERN = /^[0-9a-f]{64}$/u;

const JSON_ISSUE_REASONS = {
  invalidJson: "invalid_json",
  invalidShape: "invalid_shape",
} as const;

const FIELD_PROBLEM_REASONS = {
  missing: "missing",
  unexpected: "unexpected",
  invalid: "invalid",
  empty: "empty",
} as const;

type FieldProblemReason = (typeof FIELD_PROBLEM_REASONS)[keyof typeof FIELD_PROBLEM_REASONS];

interface LedgerFieldProblem {
  readonly field: string;
  readonly reason: FieldProblemReason;
}

type PayloadValidation =
  | { readonly ok: true; readonly fields: LedgerEntryFields }
  | { readonly ok: false; readonly problems: readonly LedgerFieldProblem[] };

export type LedgerLineParse =
  | { readonly ok: true; readonly entry: LedgerEntry }
  | { readonly ok: false; readonly issues: readonly LedgerIssueDraft[] };

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isHex64(value: unknown): value is string {
  return typeof value === "string" && HEX64_PATTERN.test(value);
}

function checkText(value: unknown): FieldProblemReason | undefined {
  if (typeof value !== "string") {
    return FIELD_PROBLEM_REASONS.invalid;
  }
  return value.trim().length > 0 ? undefined : FIELD_PROBLEM_REASONS.empty;
}

function parseLedgerAction(value: unknown): LedgerAction | undefined {
  return LEDGER_ACTIONS.find((action) => action === value);
}

function parseLedgerKind(value: unknown): ProposalKind | undefined {
  return PROPOSAL_KINDS.find((kind) => kind === value);
}

function checkFieldValue(field: LedgerField, value: unknown): FieldProblemReason | undefined {
  const invalid = FIELD_PROBLEM_REASONS.invalid;
  if (field === LEDGER_FIELDS.ts) {
    return typeof value === "string" && isValidUtcTimestamp(value) ? undefined : invalid;
  }
  if (field === LEDGER_FIELDS.action) {
    return parseLedgerAction(value) === undefined ? invalid : undefined;
  }
  if (field === LEDGER_FIELDS.proposalId) {
    return parseProposalId(value).ok ? undefined : invalid;
  }
  if (field === LEDGER_FIELDS.kind) {
    return parseLedgerKind(value) === undefined ? invalid : undefined;
  }
  if (field === LEDGER_FIELDS.ruleId) {
    return parseRuleId(value).ok ? undefined : invalid;
  }
  if (field === LEDGER_FIELDS.by || field === LEDGER_FIELDS.note) {
    return checkText(value);
  }
  if (field === LEDGER_FIELDS.ruleSha256 || field === LEDGER_FIELDS.prevHash) {
    return isHex64(value) ? undefined : invalid;
  }
  return isPositiveInteger(value) ? undefined : invalid;
}

function payloadFromValidated(raw: Readonly<Record<string, unknown>>): LedgerEntryFields {
  const seq = raw[LEDGER_FIELDS.seq];
  const ts = raw[LEDGER_FIELDS.ts];
  const action = parseLedgerAction(raw[LEDGER_FIELDS.action]);
  const proposalId = parseProposalId(raw[LEDGER_FIELDS.proposalId]);
  const kind = parseLedgerKind(raw[LEDGER_FIELDS.kind]);
  const ruleId = parseRuleId(raw[LEDGER_FIELDS.ruleId]);
  const by = raw[LEDGER_FIELDS.by];
  const prevHash = raw[LEDGER_FIELDS.prevHash];
  if (
    !isPositiveInteger(seq) ||
    typeof ts !== "string" ||
    action === undefined ||
    !proposalId.ok ||
    kind === undefined ||
    !ruleId.ok ||
    typeof by !== "string" ||
    typeof prevHash !== "string"
  ) {
    throw new Error("Ledger payload passed validation but could not be normalized");
  }
  const ruleVersion = raw[LEDGER_FIELDS.ruleVersion];
  const note = raw[LEDGER_FIELDS.note];
  const ruleSha256 = raw[LEDGER_FIELDS.ruleSha256];
  return {
    seq,
    ts,
    action,
    proposal_id: proposalId.value,
    kind,
    rule_id: ruleId.value,
    ...(typeof ruleVersion === "number" ? { rule_version: ruleVersion } : {}),
    by,
    ...(typeof note === "string" ? { note } : {}),
    ...(typeof ruleSha256 === "string" ? { rule_sha256: ruleSha256 } : {}),
    prev_hash: prevHash,
  };
}

function unknownKeyProblems(raw: Readonly<Record<string, unknown>>): readonly LedgerFieldProblem[] {
  return Object.keys(raw)
    .filter((key) => !KNOWN_FIELDS.has(key))
    .toSorted()
    .map((key) => ({ field: key, reason: FIELD_PROBLEM_REASONS.unexpected }));
}

function payloadFieldProblems(raw: Readonly<Record<string, unknown>>): readonly LedgerFieldProblem[] {
  const problems: LedgerFieldProblem[] = [];
  const action = parseLedgerAction(raw[LEDGER_FIELDS.action]);
  const approving = action === LEDGER_ACTION_VALUES.approve;
  const rejecting = action === LEDGER_ACTION_VALUES.reject;
  for (const field of PAYLOAD_FIELDS) {
    const required = !OPTIONAL_FIELDS.has(field) || (approving && APPROVAL_FIELDS.has(field));
    if (!Object.hasOwn(raw, field)) {
      if (required) {
        problems.push({ field, reason: FIELD_PROBLEM_REASONS.missing });
      }
      continue;
    }
    if (rejecting && APPROVAL_FIELDS.has(field)) {
      problems.push({ field, reason: FIELD_PROBLEM_REASONS.unexpected });
      continue;
    }
    const reason = checkFieldValue(field, raw[field]);
    if (reason !== undefined) {
      problems.push({ field, reason });
    }
  }
  return problems;
}

function validateLedgerPayload(raw: Readonly<Record<string, unknown>>): PayloadValidation {
  const problems = [...unknownKeyProblems(raw), ...payloadFieldProblems(raw)];
  if (problems.length > 0) {
    return { ok: false, problems };
  }
  return { ok: true, fields: payloadFromValidated(raw) };
}

function fieldProblemError(problem: LedgerFieldProblem): NormaError {
  if (problem.field === LEDGER_FIELDS.ts) {
    return fieldError(LEDGER_FIELDS.ts, VALIDATION_REASONS.invalidTimestamp);
  }
  if (problem.reason === FIELD_PROBLEM_REASONS.empty) {
    return fieldError(problem.field, VALIDATION_REASONS.empty);
  }
  return fieldError(problem.field, VALIDATION_REASONS.invalidField);
}

export function buildLedgerEntry(input: LedgerEntryInput): Result<LedgerEntry> {
  const note = typeof input.note === "string" && input.note.trim().length === 0 ? undefined : input.note;
  const raw: Record<string, unknown> = {
    [LEDGER_FIELDS.seq]: input.seq,
    [LEDGER_FIELDS.ts]: input.ts,
    [LEDGER_FIELDS.action]: input.action,
    [LEDGER_FIELDS.proposalId]: input.proposal_id,
    [LEDGER_FIELDS.kind]: input.kind,
    [LEDGER_FIELDS.ruleId]: input.rule_id,
    ...optionalField(LEDGER_FIELDS.ruleVersion, input.rule_version),
    [LEDGER_FIELDS.by]: input.by,
    ...optionalField(LEDGER_FIELDS.note, note),
    ...optionalField(LEDGER_FIELDS.ruleSha256, input.rule_sha256),
    [LEDGER_FIELDS.prevHash]: input.prev_hash,
  };
  const validation = validateLedgerPayload(raw);
  if (!validation.ok) {
    const firstProblem = validation.problems[0];
    if (firstProblem === undefined) {
      throw new Error("Ledger validation failed without field problems");
    }
    return err(fieldProblemError(firstProblem));
  }
  return ok({ ...validation.fields, hash: computeLedgerHash(validation.fields) });
}

function fieldIssue(field: string, reason: FieldProblemReason): LedgerIssueDraft {
  return {
    code: ISSUE_CODES.ledgerFields,
    params: { [ERROR_PARAM_KEYS.field]: field, [ERROR_PARAM_KEYS.reason]: reason },
  };
}

function jsonIssue(reason: string): LedgerIssueDraft {
  return { code: ISSUE_CODES.ledgerJson, params: { [ERROR_PARAM_KEYS.reason]: reason } };
}

export function parseLedgerLine(line: string): LedgerLineParse {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return { ok: false, issues: [jsonIssue(JSON_ISSUE_REASONS.invalidJson)] };
  }
  if (!isRecord(raw)) {
    return { ok: false, issues: [jsonIssue(JSON_ISSUE_REASONS.invalidShape)] };
  }
  const validation = validateLedgerPayload(raw);
  if (!validation.ok) {
    return {
      ok: false,
      issues: validation.problems.map((problem) => fieldIssue(problem.field, problem.reason)),
    };
  }
  if (!Object.hasOwn(raw, LEDGER_FIELDS.hash)) {
    return { ok: false, issues: [fieldIssue(LEDGER_FIELDS.hash, FIELD_PROBLEM_REASONS.missing)] };
  }
  const hash = raw[LEDGER_FIELDS.hash];
  if (!isHex64(hash)) {
    return { ok: false, issues: [fieldIssue(LEDGER_FIELDS.hash, FIELD_PROBLEM_REASONS.invalid)] };
  }
  return { ok: true, entry: { ...validation.fields, hash } };
}

export function parseLedgerEntry(line: string): Result<LedgerEntry> {
  const parsed = parseLedgerLine(line);
  if (parsed.ok) {
    return ok(parsed.entry);
  }
  const firstIssue = parsed.issues[0];
  if (firstIssue === undefined) {
    throw new Error("Ledger line parsing failed without issues");
  }
  return err(
    new NormaError(ERROR_CODES.invalidLedger, {
      ...firstIssue.params,
      [ERROR_PARAM_KEYS.detail]: firstIssue.code,
    }),
  );
}
