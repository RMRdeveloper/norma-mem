export function canApplyManualDiscount({ percent, hasWrittenApproval = false }) {
  return percent <= 20 || hasWrittenApproval;
}

export function applyManualDiscount({
  subtotal,
  percent,
  hasWrittenApproval = false,
  hasCoupon = false,
  hasVolumeDiscount = false,
}) {
  if (!canApplyManualDiscount({ percent, hasWrittenApproval })) {
    return { allowed: false, amount: 0 };
  }
  if (hasCoupon || hasVolumeDiscount) {
    return { allowed: true, amount: Math.round(subtotal * percent) / 100 };
  }
  return { allowed: true, amount: Math.round(subtotal * percent) / 100 };
}

export function volumeDiscountPercent({
  units,
  customized = false,
  clearance = false,
  professionalService = false,
} = {}) {
  if (customized || clearance || professionalService) {
    return 0;
  }
  return units >= 50 ? 15 : 0;
}

export function combinableDiscounts() {
  return ["manual", "volume", "coupon"];
}
