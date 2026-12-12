const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const RefillLog = require("../models/RefillLog");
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

test("rejects invalid refill quantities before database access", async (t) => {
  const originalFindById = Medication.findById;
  Medication.findById = async () => {
    assert.fail("invalid quantities must be rejected before lookup");
  };
  t.after(() => {
    Medication.findById = originalFindById;
  });

  for (const quantityAdded of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, ""]) {
    const response = createResponse();
    await refillController.recordRefill({
      body: {
        medicationId,
        quantityAdded,
        requestId: "request-123456"
      },
      user: { _id: caregiverId }
    }, response);
    assert.equal(response.statusCode, 400);
  }
});

test("returns the existing refill for an idempotent retry without changing stock", async (t) => {
  const originals = {
    medicationFindById: Medication.findById,
    patientFindOne: Patient.findOne,
    refillFindOne: RefillLog.findOne
  };
  Medication.findById = async () => ({
    _id: medicationId,
    patient: patientId,
    isArchived: false,
    status: "active",
    isActive: true
  });
  Patient.findOne = () => ({ select: async () => ({ _id: patientId }) });
  const existingRefill = {
    _id: "507f1f77bcf86cd799439014",
    medication: medicationId,
    recordedBy: caregiverId,
    quantityAdded: 3
  };
  RefillLog.findOne = async () => existingRefill;
  t.after(() => {
    Medication.findById = originals.medicationFindById;
    Patient.findOne = originals.patientFindOne;
    RefillLog.findOne = originals.refillFindOne;
  });

  const response = createResponse();
  await refillController.recordRefill({
    body: {
      medicationId,
      quantityAdded: 3,
      requestId: "request-123456"
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.duplicate, true);
  assert.equal(response.body.refill, existingRefill);
});

test("reports a transaction failure instead of claiming a refill succeeded", async (t) => {
  const originals = {
    medicationFindById: Medication.findById,
    medicationFindOneAndUpdate: Medication.findOneAndUpdate,
    patientFindOne: Patient.findOne,
    patientFindOneAndUpdate: Patient.findOneAndUpdate,
    refillFindOne: RefillLog.findOne,
    startSession: mongoose.startSession
  };
  const patient = { _id: patientId };
  Medication.findById = async () => ({
    _id: medicationId,
    patient: patientId,
    isArchived: false,
    status: "active",
    isActive: true
  });
  Medication.findOneAndUpdate = async () => {
    assert.fail("inventory must not be changed before the transaction callback");
  };
  Patient.findOne = () => ({ select: async () => patient });
  Patient.findOneAndUpdate = async () => patient;
  RefillLog.findOne = async () => null;
  mongoose.startSession = async () => ({
    withTransaction: async () => {
      throw new Error("isolated transaction failure");
    },
    endSession: async () => {}
  });
  t.after(() => {
    Medication.findById = originals.medicationFindById;
    Medication.findOneAndUpdate = originals.medicationFindOneAndUpdate;
    Patient.findOne = originals.patientFindOne;
    Patient.findOneAndUpdate = originals.patientFindOneAndUpdate;
    RefillLog.findOne = originals.refillFindOne;
    mongoose.startSession = originals.startSession;
  });

  const response = createResponse();
  await refillController.recordRefill({
    body: {
      medicationId,
      quantityAdded: 3,
      requestId: "transaction-failure-test"
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 500);
  assert.equal(response.body.success, false);
  assert.notEqual(response.statusCode, 201);
});
