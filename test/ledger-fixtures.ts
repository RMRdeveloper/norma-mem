import {
  GENESIS_PREV_HASH,
  buildLedgerEntry,
  parseLedgerEntry,
  type LedgerEntry,
  type LedgerEntryInput,
  type LedgerIssue,
} from "#core/ledger.ts";
import { parseRule, ruleToMarkdown } from "#core/rules.ts";
import { VALIDATION_REASONS } from "#core/types.ts";

import { requireOk } from "./helpers.ts";

export const SHA256_ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
export const SHA256_EMPTY = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
export const UTF8_TEXT = "Facturación mensual — regla ñandú";
export const UTF8_HASH = "f751baef4c321a968119d43c4322a96cbbef90cd75ac877a586b316ab54b4789";
const RULE_SOURCE = `---\nid: REG-FAC-001\ntitle: Facturación mensual\nstatus: active\nversion: 2\nowner: Finanzas\ntags:\n  - facturacion\nscope:\n  - billing\nupdated_at: "2027-01-07"\napproved_by: "Ronald M."\n---\n\nLas facturas se emiten el último día hábil de cada mes.\n`;
export const RULE_MARKDOWN = ruleToMarkdown(requireOk(parseRule(RULE_SOURCE)));
export const RULE_SHA256 = "949f613b1ba8bdf61b8b19dc8cf844f18df55dbef4b28091e222dc8d5386f08c";
export const RULE_SHA256_CHANGED = "670494b616bf48602ae55368e31388e183f064fe40bf444c940a3d9ff21d481d";
export const APPROVE_HASH = "6f77e4b99a4c9000fb7ad5594a702214e8e2d6e01ef5fdf40585a52120e3feda";
export const REJECT_HASH = "514a923955b62075737c9af36837189ef6a7d4b4d6a14ef96d89a8300bc19d01";
export const REJECT_NO_NOTE_HASH = "cd43db55b7343cec8a0ff6f208b421b17a5dea01a88cee0dacf27bc7c06d8aed";
export const APPROVE2_HASH = "36420890687e2ccd1ed5864cf1a34446292e8e16ca634606de4007d9f4c7cf65";
const INVALID_FIELD = VALIDATION_REASONS.invalidField;
const INVALID_TIMESTAMP = VALIDATION_REASONS.invalidTimestamp;
const EMPTY = VALIDATION_REASONS.empty;
export const APPROVE_LINE = `{"seq":1,"ts":"2027-01-01T05:20:00.000Z","action":"approve","proposal_id":"P-0001","kind":"create","rule_id":"REG-DESC-001","rule_version":1,"by":"Ronald M.","rule_sha256":"${RULE_SHA256}","prev_hash":"${GENESIS_PREV_HASH}","hash":"${APPROVE_HASH}"}`;
export const REJECT_LINE = `{"seq":2,"ts":"2027-01-01T05:25:00.000Z","action":"reject","proposal_id":"P-0002","kind":"update","rule_id":"REG-DESC-001","by":"Ronald M.","note":"Falta aprobación de dirección","prev_hash":"${APPROVE_HASH}","hash":"${REJECT_HASH}"}`;
export const APPROVE2_LINE = `{"seq":3,"ts":"2027-01-01T06:00:00.000Z","action":"approve","proposal_id":"P-0003","kind":"update","rule_id":"REG-DESC-001","rule_version":2,"by":"Ana Pérez","note":"Revisado","rule_sha256":"${RULE_SHA256}","prev_hash":"${REJECT_HASH}","hash":"${APPROVE2_HASH}"}`;
export const REJECT_NO_NOTE_LINE = `{"seq":2,"ts":"2027-01-01T05:25:00.000Z","action":"reject","proposal_id":"P-0002","kind":"update","rule_id":"REG-DESC-001","by":"Ronald M.","prev_hash":"${APPROVE_HASH}","hash":"${REJECT_NO_NOTE_HASH}"}`;
export const CHAIN_LINES = [APPROVE_LINE, REJECT_LINE, APPROVE2_LINE];
export const APPROVE_FIELDS: LedgerEntryInput = requireOk(parseLedgerEntry(APPROVE_LINE));
export const REJECT_FIELDS: LedgerEntryInput = requireOk(parseLedgerEntry(REJECT_LINE));
const RULE_SHA_FIELD = `"rule_sha256":"${RULE_SHA256}",`;
const APPROVE_NO_APPROVAL_FIELDS = strip(APPROVE_LINE, '"rule_version":1,', RULE_SHA_FIELD);
const REJECT_WITH_VERSION = REJECT_LINE.replace('"by":', '"rule_version":1,"by":');
const REJECT_WITH_APPROVAL_FIELDS = REJECT_WITH_VERSION.replace('"prev_hash":', `${RULE_SHA_FIELD}"prev_hash":`);

export function strip(line: string, ...parts: readonly string[]): string {
  return parts.reduce((current, part) => current.replace(part, ""), line);
}

export function build(input: LedgerEntryInput): LedgerEntry {
  return requireOk(buildLedgerEntry(input));
}

export function issueKeys(issues: readonly LedgerIssue[]): string {
  return issues.map((issue) => `${issue.line}:${issue.code}`).join(",");
}

export const INVALID_BUILD_CASES: readonly (readonly [string, LedgerEntryInput, string, string])[] = [
  ["approve without rule_version", { ...APPROVE_FIELDS, rule_version: undefined }, "rule_version", INVALID_FIELD],
  ["approve without rule_sha256", { ...APPROVE_FIELDS, rule_sha256: undefined }, "rule_sha256", INVALID_FIELD],
  ["reject with rule_version", { ...REJECT_FIELDS, rule_version: 1 }, "rule_version", INVALID_FIELD],
  ["reject with rule_sha256", { ...REJECT_FIELDS, rule_sha256: RULE_SHA256 }, "rule_sha256", INVALID_FIELD],
  ["seq zero", { ...APPROVE_FIELDS, seq: 0 }, "seq", INVALID_FIELD],
  ["seq negative", { ...APPROVE_FIELDS, seq: -2 }, "seq", INVALID_FIELD],
  ["seq fractional", { ...APPROVE_FIELDS, seq: 1.5 }, "seq", INVALID_FIELD],
  ["ts with offset", { ...APPROVE_FIELDS, ts: "2027-01-01T05:20:00+00:00" }, "ts", INVALID_TIMESTAMP],
  ["ts impossible date", { ...APPROVE_FIELDS, ts: "2027-02-30T05:20:00.000Z" }, "ts", INVALID_TIMESTAMP],
  ["empty by", { ...APPROVE_FIELDS, by: "" }, "by", EMPTY],
  ["blank by", { ...APPROVE_FIELDS, by: "   " }, "by", EMPTY],
  ["short rule_sha256", { ...APPROVE_FIELDS, rule_sha256: RULE_SHA256.slice(1) }, "rule_sha256", INVALID_FIELD],
  ["long rule_sha256", { ...APPROVE_FIELDS, rule_sha256: `${RULE_SHA256}0` }, "rule_sha256", INVALID_FIELD],
  ["non-hex rule_sha256", { ...APPROVE_FIELDS, rule_sha256: "g".repeat(64) }, "rule_sha256", INVALID_FIELD],
  ["short prev_hash", { ...APPROVE_FIELDS, prev_hash: "0".repeat(63) }, "prev_hash", INVALID_FIELD],
  ["unsupported action", { ...APPROVE_FIELDS, action: "publish" }, "action", INVALID_FIELD],
  ["unsupported kind", { ...APPROVE_FIELDS, kind: "delete" }, "kind", INVALID_FIELD],
  ["invalid proposal_id", { ...APPROVE_FIELDS, proposal_id: "P-1" }, "proposal_id", INVALID_FIELD],
  ["invalid rule_id", { ...APPROVE_FIELDS, rule_id: "reg-desc-001" }, "rule_id", INVALID_FIELD],
  ["zero rule_version", { ...APPROVE_FIELDS, rule_version: 0 }, "rule_version", INVALID_FIELD],
];

export const FIELD_PROBLEM_CASES: readonly (readonly [string, string, string])[] = [
  ["missing by", strip(APPROVE_LINE, '"by":"Ronald M.",'), "by:missing"],
  ["missing hash", strip(APPROVE_LINE, `,"hash":"${APPROVE_HASH}"`), "hash:missing"],
  ["extra field", APPROVE_LINE.replace("}", ',"extra":true}'), "extra:unexpected"],
  ["approve without approval fields", APPROVE_NO_APPROVAL_FIELDS, "rule_version:missing,rule_sha256:missing"],
  ["reject with approval fields", REJECT_WITH_APPROVAL_FIELDS, "rule_version:unexpected,rule_sha256:unexpected"],
  ["blank by", APPROVE_LINE.replace('"by":"Ronald M."', '"by":"   "'), "by:empty"],
  ["blank note", APPROVE_LINE.replace('"rule_sha256"', '"note":"","rule_sha256"'), "note:empty"],
  ["zero seq", APPROVE_LINE.replace('"seq":1', '"seq":0'), "seq:invalid"],
  ["fractional seq", APPROVE_LINE.replace('"seq":1', '"seq":1.5'), "seq:invalid"],
  ["invalid ts", APPROVE_LINE.replace("2027-01-01T05:20:00.000Z", "2027-13-01T05:20:00.000Z"), "ts:invalid"],
  ["invalid action", APPROVE_LINE.replace('"action":"approve"', '"action":"publish"'), "action:invalid"],
  ["invalid kind", APPROVE_LINE.replace('"kind":"create"', '"kind":"delete"'), "kind:invalid"],
  ["invalid proposal_id", APPROVE_LINE.replace("P-0001", "P-1"), "proposal_id:invalid"],
  ["invalid rule_id", APPROVE_LINE.replace("REG-DESC-001", "bad"), "rule_id:invalid"],
  ["zero rule_version", APPROVE_LINE.replace('"rule_version":1', '"rule_version":0'), "rule_version:invalid"],
  ["short rule_sha256", APPROVE_LINE.replace(RULE_SHA256, "abc"), "rule_sha256:invalid"],
  ["short prev_hash", APPROVE_LINE.replace(GENESIS_PREV_HASH, "abc"), "prev_hash:invalid"],
  ["short hash", APPROVE_LINE.replace(APPROVE_HASH, "abc"), "hash:invalid"],
];

export const HASH_TAMPER_CASES: readonly (readonly [string, string])[] = [
  ["by", APPROVE_LINE.replace("Ronald M.", "Ronald X.")],
  ["ts", APPROVE_LINE.replace("05:20:00", "05:21:00")],
  ["rule_sha256", APPROVE_LINE.replace(RULE_SHA256, "0".repeat(64))],
  ["rule_id", APPROVE_LINE.replace("REG-DESC-001", "REG-DESC-002")],
];
