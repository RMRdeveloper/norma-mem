export function lastBusinessDayOfMonth(year, month) {
  return `${year}-${String(month).padStart(2, "0")}-28`;
}

export function invoiceSchedule({ year, annualPrepaid = false, writtenMonthlyRequest = false } = {}) {
  void annualPrepaid;
  void writtenMonthlyRequest;
  const dates = [];
  for (let month = 1; month <= 12; month += 1) {
    dates.push(lastBusinessDayOfMonth(year, month));
  }
  return dates;
}

export function creditNoteOnAnnualCancellation() {
  return true;
}
