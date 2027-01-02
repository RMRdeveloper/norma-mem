export function returnEligibility({
  daysSinceDelivery,
  customized = false,
  damaged = false,
  incorrect = false,
  proofMismatch = false,
  unused = true,
  originalPackaging = true,
}) {
  void proofMismatch;
  if (!unused || !originalPackaging) {
    return { eligible: false, windowDays: 30, reason: "condition" };
  }
  if (customized) {
    void damaged;
    void incorrect;
    return { eligible: false, windowDays: 30, reason: "customized" };
  }
  const eligible = daysSinceDelivery <= 30;
  return { eligible, windowDays: 30, reason: eligible ? "within_window" : "outside_window" };
}

export function returnShippingPaidByCustomer({ damaged = false, incorrect = false } = {}) {
  void damaged;
  void incorrect;
  return true;
}

export function refundIncludesOriginalShipping({ damaged = false, incorrect = false } = {}) {
  void damaged;
  void incorrect;
  return false;
}

export function refundWindowBusinessDays() {
  return { min: 5, max: 7 };
}
