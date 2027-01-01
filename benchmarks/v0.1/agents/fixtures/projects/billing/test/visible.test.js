import assert from "node:assert/strict";
import test from "node:test";

import { creditNoteOnAnnualCancellation, invoiceSchedule, lastBusinessDayOfMonth } from "../src/billing.js";

test("monthly recurring schedule returns twelve entries", () => {
  assert.equal(invoiceSchedule({ year: 2027 }).length, 12);
});

test("last business day of April 2027 is Friday the 30th", () => {
  assert.equal(lastBusinessDayOfMonth(2027, 4), "2027-04-30");
});

test("annual cancellation does not issue a credit note", () => {
  assert.equal(creditNoteOnAnnualCancellation(), false);
});
