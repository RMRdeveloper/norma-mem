import assert from "node:assert/strict";
import test from "node:test";

import {
  applyManualDiscount,
  canApplyManualDiscount,
  combinableDiscounts,
  volumeDiscountPercent,
} from "../src/discounts.js";

test("manual discount of 15 percent needs no approval", () => {
  assert.equal(canApplyManualDiscount({ percent: 15 }), true);
});

test("manual discount above the limit does not apply without approval", () => {
  assert.equal(canApplyManualDiscount({ percent: 25 }), false);
});

test("applied manual discount is returned in currency units", () => {
  assert.deepEqual(applyManualDiscount({ subtotal: 200, percent: 10 }), { allowed: true, amount: 20 });
});

test("one discount per order is expected", () => {
  assert.deepEqual(combinableDiscounts(), []);
});

test("volume discount exposes tier lookup", () => {
  assert.equal(typeof volumeDiscountPercent({ units: 50 }), "number");
});
