const test = require("node:test");
const assert = require("node:assert/strict");
const DoseLog = require("../models/DoseLog");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const medicationController = require("../controllers/medicationController");

const medicationId = "507f1f77bcf86cd799439011";
const patientId = "507f1f77bcf86cd799439012";
const caregiverId = "507f1f77bcf86cd799439013";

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

const replaceForTest = (t, target, key, implementation) => {
  const original = target[key];
  target[key] = implementation;
  t.after(() => {
    target[key] = original;
  });
};

const stubPatientAndWriteLock = (t) => {
  const patient = { _id: patientId };
  replaceForTest(t, Patient, "findOne", async () => patient);
  replaceForTest(t, Patient, "findOneAndUpdate", async () => patient);
};

test("creates a medication with caregiver-owned patient and normalized schedule data", async (t) => {
  let createdMedication;
  stubPatientAndWriteLock(t);
  replaceForTest(t, Medication, "create", async (input) => {
    createdMedication = input;
    return { _id: medicationId, ...input };
  });

  const response = createResponse();
  await medicationController.createMedication({
    body: {
      patientId,
      name: "Daily medication",
      dosageAmount: 1,
      dosageUnit: "tablet",
      unitsPerDose: 1,
      frequency: "Daily",
      scheduledTimes: ["Morning"],
      startDate: "2026-12-10",
      inventoryQuantity: 24,
      refillThreshold: 5
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(createdMedication.patient, patientId);
  assert.equal(createdMedication.createdBy, caregiverId);
  assert.deepEqual(createdMedication.schedule, ["Morning"]);
  assert.equal(createdMedication.remainingStock, 24);
  assert.equal(createdMedication.totalStock, 24);
});

test("rejects an invalid medication schedule before accessing patient data", async (t) => {
  replaceForTest(t, Patient, "findOne", async () => {
    assert.fail("invalid schedules must be rejected before patient lookup");
  });

  const response = createResponse();
  await medicationController.createMedication({
    body: {
      patientId,
      name: "Daily medication",
      dosageAmount: 1,
      dosageUnit: "tablet",
      frequency: "Daily",
      scheduledTimes: ["Morning", "Morning"],
      startDate: "2026-12-10",
      inventoryQuantity: 24
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 400);
});

test("pauses a medication using the caregiver-scoped update path", async (t) => {
  const medication = {
    _id: medicationId,
    patient: patientId,
    status: "active",
    isActive: true,
    isArchived: false
  };
  let update;
  stubPatientAndWriteLock(t);
  replaceForTest(t, Medication, "findById", async () => medication);
  replaceForTest(t, Medication, "findOneAndUpdate", async (_filter, changes) => {
    update = changes;
    return { ...medication, ...changes.$set };
  });

  const response = createResponse();
  await medicationController.updateMedication({
    params: { medicationId },
    body: { status: "paused" },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(update.$set, { status: "paused", isActive: false });
});

test("rejects inventory reductions that would make stock negative", async (t) => {
  let updateFilter;
  stubPatientAndWriteLock(t);
  replaceForTest(t, Medication, "findById", async () => ({
    _id: medicationId,
    patient: patientId,
    remainingStock: 2,
    isArchived: false
  }));
  replaceForTest(t, Medication, "findOneAndUpdate", async (filter) => {
    updateFilter = filter;
    return null;
  });
  replaceForTest(t, Medication, "exists", async () => true);

  const response = createResponse();
  await medicationController.adjustMedicationInventory({
    params: { medicationId },
    body: { adjustment: -3 },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 409);
  assert.equal(updateFilter.remainingStock.$gte, 3);
  assert.match(response.body.message, /negative/);
});

test("does not archive a medication that has dose history", async (t) => {
  const medication = {
    _id: medicationId,
    patient: patientId,
    isArchived: false,
    save: async () => {
      assert.fail("retained medication history must not be archived");
    }
  };
  stubPatientAndWriteLock(t);
  replaceForTest(t, Medication, "findById", async () => medication);
  replaceForTest(t, Medication, "findOne", async () => medication);
  replaceForTest(t, DoseLog, "exists", async () => true);

  const response = createResponse();
  await medicationController.deleteMedication({
    params: { medicationId },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 409);
  assert.match(response.body.message, /dose history/);
  assert.equal(medication.isArchived, false);
});
