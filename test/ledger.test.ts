import assert from "node:assert/strict";
import test from "node:test";

import {
  GENESIS_PREV_HASH,
  buildLedgerEntry,
  parseLedgerEntry,
  serializeLedgerEntry,
  sha256Hex,
  verifyLedger,
  verifyLedgerLines,
} from "#core/ledger.ts";
import { ERROR_CODES, ISSUE_CODES } from "#core/types.ts";

import { requireErr, requireOk } from "./helpers.ts";
import {
  APPROVE2_HASH,
  APPROVE2_LINE,
  APPROVE_FIELDS,
  APPROVE_HASH,
  APPROVE_LINE,
  CHAIN_LINES,
  FIELD_PROBLEM_CASES,
  HASH_TAMPER_CASES,
  INVALID_BUILD_CASES,
  REJECT_FIELDS,
  REJECT_HASH,
  REJECT_LINE,
  REJECT_NO_NOTE_HASH,
  REJECT_NO_NOTE_LINE,
  RULE_MARKDOWN,
  RULE_SHA256,
  RULE_SHA256_CHANGED,
  SHA256_ABC,
  SHA256_EMPTY,
  UTF8_HASH,
  UTF8_TEXT,
  build,
  issueKeys,
  strip,
} from "./ledger-fixtures.ts";

test("sha256Hex matches known SHA-256 vectors and UTF-8 bytes", () => {
  assert.equal(sha256Hex("abc"), SHA256_ABC);
  assert.equal(sha256Hex(""), SHA256_EMPTY);
  assert.equal(sha256Hex(Uint8Array.from([0x61, 0x62, 0x63])), SHA256_ABC);
  assert.equal(sha256Hex(UTF8_TEXT), UTF8_HASH);
  assert.equal(sha256Hex(Buffer.from(UTF8_TEXT, "utf8")), UTF8_HASH);
  assert.equal(sha256Hex(new Uint8Array(Buffer.from(UTF8_TEXT, "utf8"))), UTF8_HASH);
  assert.notEqual(sha256Hex(Buffer.from(UTF8_TEXT, "latin1")), UTF8_HASH);
});

test("buildLedgerEntry reproduces independent approve, reject and no-note lines and hashes", () => {
  const approve = build(APPROVE_FIELDS);
  assert.equal(GENESIS_PREV_HASH, "0".repeat(64));
  assert.equal(approve.prev_hash, GENESIS_PREV_HASH);
  assert.equal(approve.hash, APPROVE_HASH);
  assert.equal(serializeLedgerEntry(approve), APPROVE_LINE);
  assert.equal(APPROVE_LINE.includes(", "), false);
  assert.equal(APPROVE_LINE.includes(": "), false);
  assert.equal(APPROVE_LINE.includes("null"), false);
  const reject = build(REJECT_FIELDS);
  assert.equal(reject.hash, REJECT_HASH);
  assert.equal(serializeLedgerEntry(reject), REJECT_LINE);
  const withoutNote = build({ ...REJECT_FIELDS, note: "" });
  assert.equal(serializeLedgerEntry(withoutNote), REJECT_NO_NOTE_LINE);
  assert.equal(withoutNote.hash, REJECT_NO_NOTE_HASH);
  assert.equal(Object.hasOwn(withoutNote, "note"), false);
  assert.equal(build({ ...REJECT_FIELDS, note: "   " }).hash, REJECT_NO_NOTE_HASH);
  assert.equal(build({ ...APPROVE_FIELDS, note: "" }).hash, APPROVE_HASH);
});

test("rule_sha256 hashes the exact UTF-8 bytes of the canonical rule markdown", () => {
  assert.match(RULE_MARKDOWN, /Facturación mensual/u);
  assert.match(RULE_MARKDOWN, /día hábil/u);
  assert.equal(sha256Hex(RULE_MARKDOWN), RULE_SHA256);
  assert.equal(sha256Hex(Buffer.from(RULE_MARKDOWN, "utf8")), RULE_SHA256);
  assert.equal(sha256Hex(new Uint8Array(Buffer.from(RULE_MARKDOWN, "utf8"))), RULE_SHA256);
  const changedTitle = RULE_MARKDOWN.replace("mensual", "anual");
  const changedAccent = RULE_MARKDOWN.replace("día", "dia");
  assert.equal(sha256Hex(changedTitle), RULE_SHA256_CHANGED);
  assert.notEqual(sha256Hex(changedTitle), RULE_SHA256);
  assert.notEqual(sha256Hex(changedAccent), RULE_SHA256);
});

test("a chain of approve and reject entries links prev_hash and verifies cleanly", () => {
  const entries = CHAIN_LINES.map((raw) => requireOk(parseLedgerEntry(raw)));
  assert.deepEqual(
    entries.map((entry) => entry.hash),
    [APPROVE_HASH, REJECT_HASH, APPROVE2_HASH],
  );
  assert.deepEqual(
    entries.map((entry) => entry.prev_hash),
    [GENESIS_PREV_HASH, APPROVE_HASH, REJECT_HASH],
  );
  const verification = verifyLedgerLines(CHAIN_LINES);
  assert.equal(verification.ok, true);
  assert.deepEqual(verification.issues, []);
  assert.deepEqual(verification.entries, entries);
  assert.equal(verification.nextSeq, 4);
  assert.equal(verification.lastHash, APPROVE2_HASH);
  const verified = requireOk(verifyLedger(CHAIN_LINES));
  assert.deepEqual(verified.entries, entries);
  assert.equal(verified.nextSeq, 4);
  assert.equal(verified.lastHash, APPROVE2_HASH);
});

test("empty lines are ignored and an empty ledger verifies with genesis values", () => {
  const expected = { ok: true, entries: [], issues: [], nextSeq: 1, lastHash: GENESIS_PREV_HASH };
  assert.deepEqual(verifyLedgerLines([]), expected);
  assert.deepEqual(verifyLedgerLines(["", "   ", "\t"]), expected);
  assert.deepEqual(requireOk(verifyLedger([])), { entries: [], nextSeq: 1, lastHash: GENESIS_PREV_HASH });
  const padded = verifyLedgerLines(["", APPROVE_LINE, "   ", REJECT_LINE, "\t", APPROVE2_LINE, ""]);
  assert.equal(padded.ok, true);
  assert.deepEqual(
    padded.entries.map((entry) => entry.seq),
    [1, 2, 3],
  );
  assert.equal(padded.nextSeq, 4);
  assert.equal(padded.lastHash, APPROVE2_HASH);
});

test("buildLedgerEntry rejects invalid inputs with validation errors", () => {
  for (const [name, input, field, reason] of INVALID_BUILD_CASES) {
    const error = requireErr(buildLedgerEntry(input));
    assert.equal(error.code, ERROR_CODES.validation, name);
    assert.equal(error.params["field"], field, name);
    assert.equal(error.params["reason"], reason, name);
  }
});

test("verifyLedgerLines reports modified by, ts, rule_sha256 and rule_id as ledger_hash", () => {
  for (const [name, tampered] of HASH_TAMPER_CASES) {
    const lines = [tampered, REJECT_LINE, APPROVE2_LINE];
    const verification = verifyLedgerLines(lines);
    const [issue] = verification.issues;
    assert.equal(verification.ok, false, name);
    assert.equal(issueKeys(verification.issues), "1:ledger_hash", name);
    assert.equal(verification.entries.length, 3, name);
    assert.equal(issue?.line, 1, name);
    assert.equal(issue?.params["seq"], 1, name);
    assert.equal(issue?.params["actual"], APPROVE_HASH, name);
    assert.match(String(issue?.params["expected"]), /^[0-9a-f]{64}$/u, name);
    assert.notEqual(issue?.params["expected"], APPROVE_HASH, name);
    const error = requireErr(verifyLedger(lines));
    assert.equal(error.code, ERROR_CODES.invalidLedger, name);
    assert.equal(error.params["detail"], "ledger_hash (line 1)", name);
  }
});

test("verifyLedgerLines detects deleted, reordered and inserted lines", () => {
  const deleted = verifyLedgerLines([APPROVE_LINE, APPROVE2_LINE]);
  assert.equal(issueKeys(deleted.issues), "2:ledger_secuencia,2:ledger_encadenamiento");
  assert.equal(deleted.issues[0]?.params["seq"], 3);
  assert.equal(deleted.issues[0]?.params["expected"], 2);
  assert.equal(deleted.issues[0]?.params["actual"], 3);
  assert.equal(deleted.issues[1]?.params["expected"], APPROVE_HASH);
  assert.equal(deleted.issues[1]?.params["actual"], REJECT_HASH);
  assert.deepEqual(
    deleted.entries.map((entry) => entry.seq),
    [1, 3],
  );
  const reordered = verifyLedgerLines([REJECT_LINE, APPROVE_LINE, APPROVE2_LINE]);
  assert.equal(
    issueKeys(reordered.issues),
    "1:ledger_secuencia,1:ledger_encadenamiento,2:ledger_secuencia,2:ledger_encadenamiento,3:ledger_secuencia,3:ledger_encadenamiento",
  );
  const inserted = verifyLedgerLines([APPROVE_LINE, REJECT_LINE, REJECT_LINE, APPROVE2_LINE]);
  assert.equal(issueKeys(inserted.issues), "3:ledger_secuencia,3:ledger_encadenamiento");
  assert.equal(requireErr(verifyLedger([APPROVE_LINE, APPROVE2_LINE])).params["detail"], "ledger_secuencia (line 2)");
});

test("verifyLedgerLines reports invalid JSON or shape once and resynchronizes after it", () => {
  const lines = [APPROVE_LINE, '{"seq":2,"ts":', APPROVE2_LINE];
  const broken = verifyLedgerLines(lines);
  assert.equal(broken.ok, false);
  assert.equal(issueKeys(broken.issues), "2:ledger_json");
  assert.equal(broken.issues[0]?.line, 2);
  assert.equal(broken.issues[0]?.params["line"], 2);
  assert.equal(broken.issues[0]?.params["reason"], "invalid_json");
  assert.deepEqual(
    broken.entries.map((entry) => entry.seq),
    [1, 3],
  );
  assert.equal(broken.nextSeq, 4);
  assert.equal(broken.lastHash, APPROVE2_HASH);
  for (const shape of ["[]", "null", "42"]) {
    const verification = verifyLedgerLines([shape]);
    assert.equal(issueKeys(verification.issues), "1:ledger_json");
    assert.equal(verification.issues[0]?.params["reason"], "invalid_shape");
    assert.deepEqual(verification.entries, []);
  }
  assert.equal(requireErr(verifyLedger(lines)).params["detail"], "ledger_json (line 2)");
});

test("verifyLedgerLines classifies missing, extra, approve and reject field problems as ledger_campos", () => {
  for (const [name, tampered, expected] of FIELD_PROBLEM_CASES) {
    const verification = verifyLedgerLines([tampered]);
    assert.equal(verification.ok, false, name);
    assert.equal(
      verification.issues.every((issue) => issue.code === ISSUE_CODES.ledgerFields && issue.line === 1),
      true,
      name,
    );
    const actual = verification.issues
      .map((issue) => `${String(issue.params["field"])}:${String(issue.params["reason"])}`)
      .join(",");
    assert.equal(actual, expected, name);
    assert.deepEqual(verification.entries, [], name);
  }
  const resynced = verifyLedgerLines([APPROVE_LINE, strip(APPROVE_LINE, '"by":"Ronald M.",'), APPROVE2_LINE]);
  assert.equal(issueKeys(resynced.issues), "2:ledger_campos");
  assert.equal(resynced.ok, false);
});

test("verifyLedgerLines separates broken prev_hash, tampered hash and non-consecutive seq", () => {
  const brokenPrevLine = serializeLedgerEntry(build({ ...REJECT_FIELDS, prev_hash: "f".repeat(64) }));
  const chainBroken = verifyLedgerLines([APPROVE_LINE, brokenPrevLine]);
  assert.equal(issueKeys(chainBroken.issues), "2:ledger_encadenamiento");
  assert.equal(chainBroken.issues[0]?.params["expected"], APPROVE_HASH);
  assert.equal(chainBroken.issues[0]?.params["actual"], "f".repeat(64));
  const alteredHash = sha256Hex("otra entrada");
  const hashTamperedLine = REJECT_LINE.replace(REJECT_HASH, alteredHash);
  const hashTampered = verifyLedgerLines([APPROVE_LINE, hashTamperedLine]);
  assert.equal(issueKeys(hashTampered.issues), "2:ledger_hash");
  assert.equal(hashTampered.issues[0]?.params["expected"], REJECT_HASH);
  assert.equal(hashTampered.issues[0]?.params["actual"], alteredHash);
  assert.deepEqual(
    hashTampered.entries.map((entry) => entry.hash),
    [APPROVE_HASH, alteredHash],
  );
  assert.equal(requireErr(verifyLedger([APPROVE_LINE, hashTamperedLine])).params["detail"], "ledger_hash (line 2)");
  const gap = verifyLedgerLines([APPROVE_LINE, serializeLedgerEntry(build({ ...REJECT_FIELDS, seq: 4 }))]);
  assert.equal(issueKeys(gap.issues), "2:ledger_secuencia");
  assert.equal(gap.issues[0]?.params["seq"], 4);
  assert.equal(gap.issues[0]?.params["expected"], 2);
  assert.equal(gap.issues[0]?.params["actual"], 4);
  const startsAtTwo = verifyLedgerLines([serializeLedgerEntry(build({ ...APPROVE_FIELDS, seq: 2 }))]);
  assert.equal(issueKeys(startsAtTwo.issues), "1:ledger_secuencia");
});

test("parseLedgerEntry round-trips canonical lines and classifies invalid JSON and fields", () => {
  const approve = requireOk(parseLedgerEntry(APPROVE_LINE));
  assert.deepEqual(approve, build(APPROVE_FIELDS));
  assert.equal(serializeLedgerEntry(approve), APPROVE_LINE);
  assert.deepEqual(requireOk(parseLedgerEntry(REJECT_LINE)), build(REJECT_FIELDS));
  const invalidJson = requireErr(parseLedgerEntry('{"seq":1'));
  assert.equal(invalidJson.code, ERROR_CODES.invalidLedger);
  assert.equal(invalidJson.params["detail"], ISSUE_CODES.ledgerJson);
  assert.equal(invalidJson.params["reason"], "invalid_json");
  const invalidShape = requireErr(parseLedgerEntry("[]"));
  assert.equal(invalidShape.params["detail"], ISSUE_CODES.ledgerJson);
  assert.equal(invalidShape.params["reason"], "invalid_shape");
  const invalidField = requireErr(parseLedgerEntry(strip(APPROVE_LINE, '"by":"Ronald M.",')));
  assert.equal(invalidField.params["detail"], ISSUE_CODES.ledgerFields);
  assert.equal(invalidField.params["field"], "by");
  assert.equal(invalidField.params["reason"], "missing");
});
