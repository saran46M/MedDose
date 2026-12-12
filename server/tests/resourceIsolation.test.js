const test = require("node:test");
const assert = require("node:assert/strict");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const analyticsController = require("../controllers/analyticsController");
const patientController = require("../controllers/patientController");
const medicationController = require("../controllers/medicationController");
const doseController = require("../controllers/doseController");
const refillController = require("../controllers/refillController");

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

const stubMedicationLookup = (t, medication) => {
  const originalFindById = Medication.findById;
  Medication.findById = async () => medication;
  t.after(() => {
    Medication.findById = originalFindById;
  });
};

const stubPatientLookup = (t) => {
  const originalFindOne = Patient.findOne;
  Patient.findOne = async () => null;
  t.after(() => {
    Patient.findOne = originalFindOne;
  });
};

const stubPatientSelectLookup = (t) => {
  const originalFindOne = Patient.findOne;
  Patient.findOne = () => ({ select: async () => null });
  t.after(() => {
    Patient.findOne = originalFindOne;
  });
};

test("rejects malformed analytics patient IDs before querying the database", async (t) => {
  const originalFindOne = Patient.findOne;
  Patient.findOne = async () => {
    assert.fail("invalid patient IDs must be rejected before lookup");
  };
  t.after(() => {
    Patient.findOne = originalFindOne;
  });

  const response = createResponse();
  await analyticsController.getAdherence({
    params: { patientId: "not-an-object-id" },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 400);
});

test("patient detail lookups are scoped to the authenticated caregiver", async (t) => {
  const originalFindOne = Patient.findOne;
  let filter;
  Patient.findOne = (query) => {
    filter = query;
    return { populate: async () => null };
  };
  t.after(() => {
    Patient.findOne = originalFindOne;
  });

  const response = createResponse();
  await patientController.getPatient({
    params: { patientId },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 404);
  assert.equal(filter._id, patientId);
  assert.equal(filter.caregivers, caregiverId);
});

test("medication details do not distinguish another caregiver's record from a missing record", async (t) => {
  const originalFindById = Medication.findById;
  Medication.findById = () => ({
    populate: async () => ({
      _id: medicationId,
      patient: { _id: patientId }
    })
  });
  const originalPatientFindOne = Patient.findOne;
  Patient.findOne = () => ({ select: async () => null });
  t.after(() => {
    Medication.findById = originalFindById;
    Patient.findOne = originalPatientFindOne;
  });

  const inaccessibleResponse = createResponse();
  await medicationController.getMedication({
    params: { medicationId },
    user: { _id: caregiverId }
  }, inaccessibleResponse);

  Medication.findById = () => ({ populate: async () => null });
  const missingResponse = createResponse();
  await medicationController.getMedication({
    params: { medicationId },
    user: { _id: caregiverId }
  }, missingResponse);

  assert.equal(inaccessibleResponse.statusCode, 404);
  assert.equal(
    inaccessibleResponse.body.message,
    missingResponse.body.message
  );
});

test("dose recording returns the same 404 for another caregiver's medication and a missing medication", async (t) => {
  const foreignMedication = {
    _id: medicationId,
    patient: patientId,
    isArchived: false,
    isActive: true,
    status: "active",
    remainingStock: 4,
    unitsPerDose: 1,
    schedule: ["Morning"],
    frequency: "Daily"
  };
  stubMedicationLookup(t, foreignMedication);
  stubPatientLookup(t);

  const inaccessibleResponse = createResponse();
  await doseController.recordDose({
    body: {
      medicationId,
      scheduledDate: "2026-12-12",
      timeSlot: "Morning"
    },
    user: { _id: caregiverId }
  }, inaccessibleResponse);

  Medication.findById = async () => null;
  const missingResponse = createResponse();
  await doseController.recordDose({
    body: {
      medicationId,
      scheduledDate: "2026-12-12",
      timeSlot: "Morning"
    },
    user: { _id: caregiverId }
  }, missingResponse);

  assert.equal(inaccessibleResponse.statusCode, 404);
  assert.equal(
    inaccessibleResponse.body.message,
    missingResponse.body.message
  );
});

test("refill recording returns the same 404 for another caregiver's medication and a missing medication", async (t) => {
  const foreignMedication = {
    _id: medicationId,
    patient: patientId,
    isArchived: false,
    status: "active",
    isActive: true
  };
  stubMedicationLookup(t, foreignMedication);
  stubPatientSelectLookup(t);

  const request = {
    body: {
      medicationId,
      quantityAdded: 2,
      requestId: "request-123456"
    },
    user: { _id: caregiverId }
  };
  const inaccessibleResponse = createResponse();
  await refillController.recordRefill(request, inaccessibleResponse);

  Medication.findById = async () => null;
  const missingResponse = createResponse();
  await refillController.recordRefill(request, missingResponse);

  assert.equal(inaccessibleResponse.statusCode, 404);
  assert.equal(
    inaccessibleResponse.body.message,
    missingResponse.body.message
  );
});
