import { createHash } from "node:crypto";

import {
  ERROR_PARAM_KEYS,
  type ErrorParams,
  type IssueCode,
  type ProposalId,
  type ProposalKind,
  type RuleId,
} from "#core/types.ts";
import { optionalField } from "#core/validation.ts";

export const GENESIS_PREV_HASH = "0".repeat(64);

export const LEDGER_ACTION_VALUES = { approve: "approve", reject: "reject" } as const;

export type LedgerAction = (typeof LEDGER_ACTION_VALUES)[keyof typeof LEDGER_ACTION_VALUES];

export const LEDGER_ACTIONS: readonly LedgerAction[] = Object.values(LEDGER_ACTION_VALUES);

export const LEDGER_FIELDS = {
  seq: "seq",
  ts: "ts",
  action: "action",
  proposalId: "proposal_id",
  kind: "kind",
  ruleId: "rule_id",
  ruleVersion: "rule_version",
  by: "by",
  note: "note",
  ruleSha256: "rule_sha256",
  prevHash: "prev_hash",
  hash: "hash",
} as const;

export type LedgerField = (typeof LEDGER_FIELDS)[keyof typeof LEDGER_FIELDS];

const ALL_FIELDS: readonly LedgerField[] = Object.values(LEDGER_FIELDS);

export const PAYLOAD_FIELDS: readonly LedgerField[] = ALL_FIELDS.filter((field) => field !== LEDGER_FIELDS.hash);

export const OPTIONAL_FIELDS: ReadonlySet<LedgerField> = new Set([
  LEDGER_FIELDS.ruleVersion,
  LEDGER_FIELDS.note,
  LEDGER_FIELDS.ruleSha256,
]);

export const APPROVAL_FIELDS: ReadonlySet<LedgerField> = new Set([LEDGER_FIELDS.ruleVersion, LEDGER_FIELDS.ruleSha256]);

export const KNOWN_FIELDS: ReadonlySet<string> = new Set(ALL_FIELDS);

export const LEDGER_PARAM_KEYS = {
  line: "line",
  seq: "seq",
  expected: "expected",
  actual: "actual",
  field: ERROR_PARAM_KEYS.field,
  reason: ERROR_PARAM_KEYS.reason,
} as const;

export interface LedgerEntry {
  readonly seq: number;
  readonly ts: string;
  readonly action: LedgerAction;
  readonly proposal_id: ProposalId;
  readonly kind: ProposalKind;
  readonly rule_id: RuleId;
  readonly rule_version?: number;
  readonly by: string;
  readonly note?: string;
  readonly rule_sha256?: string;
  readonly prev_hash: string;
  readonly hash: string;
}

export interface LedgerEntryInput {
  readonly seq: number;
  readonly ts: string;
  readonly action: string;
  readonly proposal_id: string;
  readonly kind: string;
  readonly rule_id: string;
  readonly rule_version?: number | undefined;
  readonly by: string;
  readonly note?: string | undefined;
  readonly rule_sha256?: string | undefined;
  readonly prev_hash: string;
}

export interface LedgerIssue {
  readonly code: IssueCode;
  readonly line: number;
  readonly params: ErrorParams;
}

export interface LedgerVerification {
  readonly ok: boolean;
  readonly entries: readonly LedgerEntry[];
  readonly issues: readonly LedgerIssue[];
  readonly nextSeq: number;
  readonly lastHash: string;
}

export interface VerifiedLedger {
  readonly entries: readonly LedgerEntry[];
  readonly nextSeq: number;
  readonly lastHash: string;
}

export type LedgerEntryFields = Omit<LedgerEntry, "hash">;

export type LedgerIssueDraft = Omit<LedgerIssue, "line">;

export function sha256Hex(input: string | Uint8Array): string {
  const hash = createHash("sha256");
  if (typeof input === "string") {
    hash.update(input, "utf8");
  } else {
    hash.update(input);
  }
  return hash.digest("hex");
}

function serializeLedgerFields(fields: LedgerEntryFields, hash?: string): string {
  return JSON.stringify({
    [LEDGER_FIELDS.seq]: fields.seq,
    [LEDGER_FIELDS.ts]: fields.ts,
    [LEDGER_FIELDS.action]: fields.action,
    [LEDGER_FIELDS.proposalId]: fields.proposal_id,
    [LEDGER_FIELDS.kind]: fields.kind,
    [LEDGER_FIELDS.ruleId]: fields.rule_id,
    ...optionalField(LEDGER_FIELDS.ruleVersion, fields.rule_version),
    [LEDGER_FIELDS.by]: fields.by,
    ...optionalField(LEDGER_FIELDS.note, fields.note),
    ...optionalField(LEDGER_FIELDS.ruleSha256, fields.rule_sha256),
    [LEDGER_FIELDS.prevHash]: fields.prev_hash,
    ...optionalField(LEDGER_FIELDS.hash, hash),
  });
}

export function computeLedgerHash(fields: LedgerEntryFields): string {
  return sha256Hex(serializeLedgerFields(fields));
}

export function serializeLedgerEntry(entry: LedgerEntry): string {
  return serializeLedgerFields(entry, entry.hash);
}
