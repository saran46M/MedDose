const test = require("node:test");
const assert = require("node:assert/strict");
const { buildScheduledDoses } = require("../utils/scheduledDoseBuilder");

const medication = (overrides = {}) => ({
  _id: "medication-1",
  patient: "patient-1",
  medicineName: "Medication",
  dosage: "1 tablet",
  schedule: ["Morning", "Night"],
  frequency: "Daily",
  startDate: null,
  endDate: null,
  ...overrides
});

test("builds schedule rows with recorded and pending statuses", () => {
  const result = buildScheduledDoses(
    [medication()],
    [{
      medication: "medication-1",
      scheduledDate: "2026-12-12",
      timeSlot: "Morning",
      status: "Taken",
      recordedAt: new Date("2026-12-12T08:00:00.000Z")
    }],
    ["2026-12-12"]
  );

  assert.equal(result.doses.length, 2);
  assert.equal(result.doses[0].patientId, "patient-1");
  assert.equal(result.doses[0].status, "Taken");
  assert.equal(result.doses[0].medication.dosage, "1 tablet");
  assert.equal(result.doses[1].status, "Pending");
  assert.deepEqual(result.unsupportedFrequencies, []);
});

test("respects medication date bounds and reports unsupported frequency", () => {
  const result = buildScheduledDoses(
    [
      medication({
        startDate: new Date("2026-12-13T00:00:00.000Z")
      }),
      medication({
        _id: "weekly-medication",
        frequency: "Weekly"
      })
    ],
    [],
    ["2026-12-12"]
  );

  assert.equal(result.doses.length, 0);
  assert.deepEqual(result.unsupportedFrequencies, ["Weekly"]);
});
