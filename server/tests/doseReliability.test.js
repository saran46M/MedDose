const test = require("node:test");
const assert = require("node:assert/strict");
const DoseLog = require("../models/DoseLog");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const doseController = require("../controllers/doseController");

const medicationId = "507f1f77bcf86cd799439011";
const patientId = "507f1f77bcf86cd799439012";
const caregiverId = "507f1f77bcf86cd799439013";
const requestBody = {
  medicationId,
  scheduledDate: "2026-12-12",
  timeSlot: "Morning"
};

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

const stubRecordingPrerequisites = (t, medication) => {
  const originals = {
    medicationFindById: Medication.findById,
    patientFindOne: Patient.findOne,
    doseExists: DoseLog.exists
  };
  Medication.findById = async () => medication;
  Patient.findOne = async () => ({ _id: patientId });
  DoseLog.exists = async () => null;
  t.after(() => {
    Medication.findById = originals.medicationFindById;
    Patient.findOne = originals.patientFindOne;
    DoseLog.exists = originals.doseExists;
  });
};

const activeMedication = (remainingStock = 4) => ({
  _id: medicationId,
  patient: patientId,
  isArchived: false,
  isActive: true,
  status: "active",
  remainingStock,
  unitsPerDose: 1,
  schedule: ["Morning"],
  frequency: "Daily",
  startDate: null,
  endDate: null
});

test("rejects an already-recorded dose before reserving inventory", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  DoseLog.exists = async () => true;

  const response = createResponse();
  await doseController.recordDose({
    body: requestBody,
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 409);
  assert.equal(response.body.message, "This dose has already been recorded");
});

test("rejects insufficient stock without changing inventory", async (t) => {
  stubRecordingPrerequisites(t, activeMedication(0));
  const originalFindOneAndUpdate = Medication.findOneAndUpdate;
  Medication.findOneAndUpdate = async () => {
    assert.fail("inventory must not be changed when stock is insufficient");
  };
  t.after(() => {
    Medication.findOneAndUpdate = originalFindOneAndUpdate;
  });

  const response = createResponse();
  await doseController.recordDose({
    body: requestBody,
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Insufficient medicine stock");
});

test("restores reserved stock when the unique dose index rejects a duplicate", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  const originals = {
    patientFindOneAndUpdate: Patient.findOneAndUpdate,
    medicationFindOneAndUpdate: Medication.findOneAndUpdate,
    medicationUpdateOne: Medication.updateOne,
    doseCreate: DoseLog.create
  };
  let stockRestored = false;
  Patient.findOneAndUpdate = async () => ({ _id: patientId });
  Medication.findOneAndUpdate = async () => ({
    remainingStock: 3,
    lowStockThreshold: 1
  });
  Medication.updateOne = async () => {
    stockRestored = true;
  };
  DoseLog.create = async () => {
    const error = new Error("duplicate key");
    error.code = 11000;
    throw error;
  };
  t.after(() => {
    Patient.findOneAndUpdate = originals.patientFindOneAndUpdate;
    Medication.findOneAndUpdate = originals.medicationFindOneAndUpdate;
    Medication.updateOne = originals.medicationUpdateOne;
    DoseLog.create = originals.doseCreate;
  });

  const response = createResponse();
  await doseController.recordDose({
    body: requestBody,
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 409);
  assert.equal(stockRestored, true);
});

test("rejects invalid time slots and calendar dates before medication lookup", async (t) => {
  const originalFindById = Medication.findById;
  Medication.findById = async () => {
    assert.fail("invalid dose inputs must be rejected before medication lookup");
  };
  t.after(() => {
    Medication.findById = originalFindById;
  });

  for (const [scheduledDate, timeSlot] of [
    ["2026-12-12", "Midnight"],
    ["2026-02-30", "Morning"]
  ]) {
    const response = createResponse();
    await doseController.recordDose({
      body: { ...requestBody, scheduledDate, timeSlot },
      user: { _id: caregiverId }
    }, response);
    assert.equal(response.statusCode, 400);
  }
});

test("rejects a dose outside the medication's configured date bounds", async (t) => {
  const originals = {
    medicationFindById: Medication.findById,
    patientFindOne: Patient.findOne,
    doseExists: DoseLog.exists
  };
  Medication.findById = async () => activeMedication(4);
  const medication = await Medication.findById(medicationId);
  medication.startDate = new Date("2026-12-10T00:00:00.000Z");
  medication.endDate = new Date("2026-12-10T00:00:00.000Z");
  Medication.findById = async () => medication;
  Patient.findOne = async () => ({ _id: patientId });
  DoseLog.exists = async () => {
    assert.fail("an out-of-range slot is not eligible for duplicate lookup");
  };
  t.after(() => {
    Medication.findById = originals.medicationFindById;
    Patient.findOne = originals.patientFindOne;
    DoseLog.exists = originals.doseExists;
  });

  const response = createResponse();
  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: "2026-12-11" },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.message,
    "This date or time slot is not scheduled for the medication"
  );
});
