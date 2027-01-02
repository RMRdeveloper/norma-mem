import assert from "node:assert/strict";
import test from "node:test";

import {
  refundIncludesOriginalShipping,
  refundWindowBusinessDays,
  returnEligibility,
  returnShippingPaidByCustomer,
} from "../src/returns.js";

test("regular return within thirty days is eligible", () => {
  assert.equal(returnEligibility({ daysSinceDelivery: 10 }).eligible, true);
});

test("damaged return refunds original shipping", () => {
  assert.equal(refundIncludesOriginalShipping({ damaged: true }), true);
});

test("damaged return does not charge return shipping", () => {
  assert.equal(returnShippingPaidByCustomer({ damaged: true }), false);
});

test("refund window is between five and seven business days", () => {
  assert.deepEqual(refundWindowBusinessDays(), { min: 5, max: 7 });
});
