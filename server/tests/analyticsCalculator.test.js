const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateAnalyticsReport,
  formatDateInTimeZone,
  parseAnalyticsDateRange
} = require("../utils/analyticsCalculator");

const patients = [{ _id: "patient-1", fullName: "Ada Patient" }];

const medication = (overrides = {}) => ({
  _id: "medication-1",
  patient: "patient-1",
  medicineName: "Sample medication",
  status: "active",
  isActive: true,
  isArchived: false,
  frequency: "Daily",
  schedule: ["Morning"],
  startDate: null,
  endDate: null,
  ...overrides
});

const buildReport = ({
  medications = [medication()],
  doseLogs = [],
  startDate = "2025-01-01",
  endDate = "2025-01-03",
  today = "2025-01-03",
  refillLogs = []
} = {}) =>
  calculateAnalyticsReport({
    patients,
    medications,
    doseLogs,
    refillLogs,
    startDate,
    endDate,
    today,
    timeZone: "UTC",
    lowStockCount: 0
  });

test("counts taken doses and eligible schedules once", () => {
  const report = buildReport({
    doseLogs: [
      { medication: "medication-1", scheduledDate: "2025-01-01", timeSlot: "Morning", status: "Taken" },
      { medication: "medication-1", scheduledDate: "2025-01-02", timeSlot: "Morning", status: "Taken" },
      { medication: "medication-1", scheduledDate: "2025-01-03", timeSlot: "Morning", status: "Taken" }
    ]
  });

  assert.equal(report.overview.totalScheduledDoses, 3);
  assert.equal(report.overview.totalTakenDoses, 3);
  assert.equal(report.overview.totalMissedDoses, 0);
  assert.equal(report.overview.overallAdherencePercentage, 100);
});

test("derives past unrecorded doses as missed but leaves today pending", () => {
  const report = buildReport({
    doseLogs: [
      { medication: "medication-1", scheduledDate: "2025-01-01", timeSlot: "Morning", status: "Taken" }
    ]
  });

  assert.equal(report.overview.totalScheduledDoses, 3);
  assert.equal(report.overview.totalTakenDoses, 1);
  assert.equal(report.overview.totalMissedDoses, 1);
  assert.equal(report.overview.totalPendingDoses, 1);
});

test("treats a recorded skipped dose as missed", () => {
  const report = buildReport({
    doseLogs: [
      { medication: "medication-1", scheduledDate: "2025-01-02", timeSlot: "Morning", status: "Skipped" }
    ]
  });

  assert.equal(report.overview.totalMissedDoses, 2);
});

test("deduplicates dose logs for a scheduled slot and prefers a Taken record", () => {
  const report = buildReport({
    startDate: "2025-01-03",
    endDate: "2025-01-03",
    doseLogs: [
      { medication: "medication-1", scheduledDate: "2025-01-03", timeSlot: "Morning", status: "Missed" },
      { medication: "medication-1", scheduledDate: "2025-01-03", timeSlot: "Morning", status: "Taken" }
    ]
  });

  assert.equal(report.overview.totalScheduledDoses, 1);
  assert.equal(report.overview.totalTakenDoses, 1);
  assert.equal(report.overview.totalMissedDoses, 0);
  assert.match(report.warnings.join(" "), /Duplicate dose-log slots/);
});

test("returns safe empty summaries when there are no medications", () => {
  const report = buildReport({ medications: [] });

  assert.equal(report.overview.totalPatients, 1);
  assert.equal(report.overview.activeMedicationCount, 0);
  assert.equal(report.overview.totalScheduledDoses, 0);
  assert.equal(report.overview.overallAdherencePercentage, null);
});

test("respects medication start and end dates", () => {
  const report = buildReport({
    startDate: "2025-01-01",
    endDate: "2025-01-05",
    today: "2025-01-05",
    medications: [
      medication({
        startDate: new Date("2025-01-02T00:00:00.000Z"),
        endDate: new Date("2025-01-04T00:00:00.000Z")
      })
    ]
  });

  assert.equal(report.overview.totalScheduledDoses, 3);
  assert.equal(report.overview.totalMissedDoses, 3);
});

test("excludes paused, completed, and archived medication", () => {
  const report = buildReport({
    medications: [
      medication(),
      medication({ _id: "paused", status: "paused", isActive: false }),
      medication({ _id: "completed", status: "completed", isActive: false }),
      medication({ _id: "archived", isArchived: true })
    ]
  });

  assert.equal(report.overview.activeMedicationCount, 1);
  assert.equal(report.overview.totalScheduledDoses, 3);
});

test("excludes unsupported frequencies and reports a warning", () => {
  const report = buildReport({
    medications: [medication({ frequency: "Weekly" })]
  });

  assert.equal(report.overview.totalScheduledDoses, 0);
  assert.match(report.warnings.join(" "), /Unsupported frequency "Weekly"/);
});

test("rejects invalid, reversed, future, and unsupported-long ranges", () => {
  const now = new Date("2025-01-10T12:00:00.000Z");
  assert.ok(parseAnalyticsDateRange("", "2025-01-10", "UTC", now).error);
  assert.ok(parseAnalyticsDateRange("2025-01-11", "2025-01-10", "UTC", now).error);
  assert.ok(parseAnalyticsDateRange("2025-01-01", "2025-01-11", "UTC", now).error);
  assert.ok(parseAnalyticsDateRange("2024-01-01", "2025-01-10", "UTC", now).error);
  assert.ok(parseAnalyticsDateRange("2025-01-01", "2025-01-10", "Invalid/Zone", now).error);
});

test("accepts the maximum 366 inclusive calendar days and rejects the first larger range", () => {
  const now = new Date("2025-03-01T12:00:00.000Z");
  const maximumRange = parseAnalyticsDateRange(
    "2024-03-01",
    "2025-03-01",
    "UTC",
    now
  );
  const firstRejectedRange = parseAnalyticsDateRange(
    "2024-02-29",
    "2025-03-01",
    "UTC",
    now
  );

  assert.equal(maximumRange.error, undefined);
  assert.equal(maximumRange.startDate, "2024-03-01");
  assert.match(firstRejectedRange.error, /cannot exceed 366 days/);
});

test("uses the requested time zone for calendar-day boundaries", () => {
  const result = parseAnalyticsDateRange(
    "2025-03-09",
    "2025-03-09",
    "America/Los_Angeles",
    new Date("2025-03-10T06:59:00.000Z")
  );

  assert.equal(result.today, "2025-03-09");
  assert.equal(
    formatDateInTimeZone(new Date("2025-03-10T06:59:00.000Z"), "America/Los_Angeles"),
    "2025-03-09"
  );
});

test("groups refill timestamps by the selected calendar time zone", () => {
  const report = calculateAnalyticsReport({
    patients,
    medications: [],
    doseLogs: [],
    refillLogs: [
      {
        refillDate: new Date("2025-03-10T06:30:00.000Z"),
        quantityAdded: 4
      },
      {
        refillDate: new Date("2025-03-10T07:30:00.000Z"),
        quantityAdded: 8
      }
    ],
    startDate: "2025-03-09",
    endDate: "2025-03-09",
    today: "2025-03-10",
    timeZone: "America/Los_Angeles",
    lowStockCount: 2
  });

  assert.equal(report.refills.totalRefillRecords, 1);
  assert.equal(report.refills.totalUnitsAdded, 4);
  assert.equal(report.refills.currentLowStockMedicationCount, 2);
  assert.deepEqual(report.refills.activity, [
    { date: "2025-03-09", records: 1, unitsAdded: 4 }
  ]);
});
