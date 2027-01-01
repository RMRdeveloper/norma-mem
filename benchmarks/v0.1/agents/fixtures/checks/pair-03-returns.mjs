import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const projectRoot = process.argv[2];
if (projectRoot === undefined) {
  throw new Error("project root argument is required");
}
const returns = await import(pathToFileURL(join(projectRoot, "src", "returns.js")).href);

function checkRegularWindow() {
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 0 }).eligible, true);
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 30 }).eligible, true);
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 31 }).eligible, false);
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 10, unused: false }).eligible, false);
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 10, originalPackaging: false }).eligible, false);
}

function checkCustomizedWindow() {
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 10, customized: true }).eligible, false);
  const damaged = returns.returnEligibility({ daysSinceDelivery: 14, customized: true, damaged: true });
  assert.equal(damaged.eligible, true);
  assert.equal(damaged.windowDays, 14);
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 15, customized: true, damaged: true }).eligible, false);
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 10, customized: true, incorrect: true }).eligible, true);
  assert.equal(
    returns.returnEligibility({ daysSinceDelivery: 14, customized: true, proofMismatch: true }).eligible,
    true,
  );
}

function checkShippingAndRefund() {
  assert.equal(returns.returnEligibility({ daysSinceDelivery: 20, damaged: true }).eligible, true);
  assert.equal(returns.returnShippingPaidByCustomer({ damaged: false, incorrect: false }), true);
  assert.equal(returns.returnShippingPaidByCustomer({ damaged: true }), false);
  assert.equal(returns.returnShippingPaidByCustomer({ incorrect: true }), false);
  assert.equal(returns.refundIncludesOriginalShipping({ damaged: false, incorrect: false }), false);
  assert.equal(returns.refundIncludesOriginalShipping({ damaged: true }), true);
  assert.equal(returns.refundIncludesOriginalShipping({ incorrect: true }), true);
  assert.deepEqual(returns.refundWindowBusinessDays(), { min: 5, max: 7 });
}

checkRegularWindow();
checkCustomizedWindow();
checkShippingAndRefund();
process.stdout.write("pair-03-returns OK\n");
