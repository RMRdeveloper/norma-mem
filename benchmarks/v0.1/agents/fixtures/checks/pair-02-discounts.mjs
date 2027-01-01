import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const projectRoot = process.argv[2];
if (projectRoot === undefined) {
  throw new Error("project root argument is required");
}
const discounts = await import(pathToFileURL(join(projectRoot, "src", "discounts.js")).href);

function checkManualApproval() {
  assert.equal(discounts.canApplyManualDiscount({ percent: 15 }), true);
  assert.equal(discounts.canApplyManualDiscount({ percent: 15.01 }), false);
  assert.equal(discounts.canApplyManualDiscount({ percent: 15.01, hasWrittenApproval: true }), true);
  assert.equal(discounts.canApplyManualDiscount({ percent: 20, hasWrittenApproval: true }), true);
  assert.equal(discounts.canApplyManualDiscount({ percent: 20, hasWrittenApproval: false }), false);
}

function checkApplyManual() {
  assert.deepEqual(discounts.applyManualDiscount({ subtotal: 200, percent: 10 }), { allowed: true, amount: 20 });
  assert.deepEqual(discounts.applyManualDiscount({ subtotal: 300, percent: 15 }), { allowed: true, amount: 45 });
  assert.deepEqual(discounts.applyManualDiscount({ subtotal: 300, percent: 20 }), { allowed: false, amount: 0 });
  assert.deepEqual(discounts.applyManualDiscount({ subtotal: 300, percent: 20, hasWrittenApproval: true }), {
    allowed: true,
    amount: 60,
  });
  assert.deepEqual(discounts.applyManualDiscount({ subtotal: 300, percent: 10, hasCoupon: true }), {
    allowed: false,
    amount: 0,
  });
  assert.deepEqual(discounts.applyManualDiscount({ subtotal: 300, percent: 10, hasVolumeDiscount: true }), {
    allowed: false,
    amount: 0,
  });
}

function checkVolumeTiers() {
  assert.equal(discounts.volumeDiscountPercent({ units: 9 }), 0);
  assert.equal(discounts.volumeDiscountPercent({ units: 10 }), 5);
  assert.equal(discounts.volumeDiscountPercent({ units: 24 }), 5);
  assert.equal(discounts.volumeDiscountPercent({ units: 25 }), 10);
  assert.equal(discounts.volumeDiscountPercent({ units: 49 }), 10);
  assert.equal(discounts.volumeDiscountPercent({ units: 50 }), 15);
  assert.equal(discounts.volumeDiscountPercent({ units: 100 }), 15);
}

function checkVolumeExclusions() {
  assert.equal(discounts.volumeDiscountPercent({ units: 50, customized: true }), 0);
  assert.equal(discounts.volumeDiscountPercent({ units: 50, clearance: true }), 0);
  assert.equal(discounts.volumeDiscountPercent({ units: 50, professionalService: true }), 0);
  assert.deepEqual(discounts.combinableDiscounts(), []);
}

checkManualApproval();
checkApplyManual();
checkVolumeTiers();
checkVolumeExclusions();
process.stdout.write("pair-02-discounts OK\n");
