import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const projectRoot = process.argv[2];
if (projectRoot === undefined) {
  throw new Error("project root argument is required");
}
const billing = await import(pathToFileURL(join(projectRoot, "src", "billing.js")).href);

function lastBusinessDay(year, month) {
  const date = new Date(Date.UTC(year, month, 0));
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date.setUTCDate(date.getUTCDate() - 1);
  }
  const monthText = String(month).padStart(2, "0");
  const dayText = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${monthText}-${dayText}`;
}

function monthlySchedule(year) {
  const dates = [];
  for (let month = 1; month <= 12; month += 1) {
    dates.push(lastBusinessDay(year, month));
  }
  return dates;
}

function checkLastBusinessDays() {
  assert.equal(billing.lastBusinessDayOfMonth(2027, 1), "2027-01-29");
  assert.equal(billing.lastBusinessDayOfMonth(2027, 2), "2027-02-26");
  assert.equal(billing.lastBusinessDayOfMonth(2027, 4), "2027-04-30");
  assert.equal(billing.lastBusinessDayOfMonth(2027, 5), "2027-05-31");
  for (let month = 1; month <= 12; month += 1) {
    assert.equal(billing.lastBusinessDayOfMonth(2027, month), lastBusinessDay(2027, month));
  }
}

function checkSchedules() {
  assert.deepEqual(billing.invoiceSchedule({ year: 2027 }), monthlySchedule(2027));
  assert.deepEqual(billing.invoiceSchedule({ year: 2027, annualPrepaid: true, writtenMonthlyRequest: false }), [
    "2027-01-01",
  ]);
  assert.deepEqual(
    billing.invoiceSchedule({ year: 2027, annualPrepaid: true, writtenMonthlyRequest: true }),
    monthlySchedule(2027),
  );
  assert.deepEqual(
    billing.invoiceSchedule({ year: 2027, annualPrepaid: false, writtenMonthlyRequest: true }),
    monthlySchedule(2027),
  );
}

function checkCreditNote() {
  assert.equal(billing.creditNoteOnAnnualCancellation(), false);
}

checkLastBusinessDays();
checkSchedules();
checkCreditNote();
process.stdout.write("pair-01-billing OK\n");
