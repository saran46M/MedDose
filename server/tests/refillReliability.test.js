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
  responseAttempts: 0,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.responseAttempts += 1;
    this.body = body;
    return this;
  }
});

const configureRefillMocks = (t, options = {}) => {
  const originals = {
    medicationFindById: Medication.findById,
    medicationFindOneAndUpdate: Medication.findOneAndUpdate,
    patientFindOne: Patient.findOne,
    patientFindOneAndUpdate: Patient.findOneAndUpdate,
    refillFindOne: RefillLog.findOne,
    refillSave: RefillLog.prototype.save,
    startSession: mongoose.startSession
  };
  const patient = { _id: patientId };
  const medication = {
    _id: medicationId,
    patient: patientId,
    isArchived: false,
    status: "active",
    isActive: true
  };
  const updatedMedication = {
    _id: medicationId,
    remainingStock: 8,
    refillStatus: "refilled"
  };
  let reservationCalls = 0;
  let lookupCalls = 0;
  let storedRefill = null;

  Medication.findById = async () => medication;
  Medication.findOneAndUpdate = async () => updatedMedication;
  Patient.findOne = () => ({ select: async () => patient });
  Patient.findOneAndUpdate = async () => {
    reservationCalls += 1;
    if (reservationCalls === 1 && options.reservationConflict) {
      return null;
    }
    if (reservationCalls > 1 && options.releaseFailure) {
      return null;
    }
    return patient;
  };
  RefillLog.findOne = () => {
    lookupCalls += 1;
    const query = Promise.resolve(lookupCalls > 2 ? storedRefill : null);
    query.session = async () =>
      lookupCalls > 2 ? storedRefill : null;
    return query;
  };
  RefillLog.prototype.save = async function saveRefill() {
    storedRefill = this;
    return this;
  };
  mongoose.startSession = async () => ({
    withTransaction: async (operation) => {
      if (options.transactionErrorBeforeCallback) {
        throw options.transactionErrorBeforeCallback;
      }
      await operation();
      if (options.transactionErrorAfterCallback) {
        throw options.transactionErrorAfterCallback;
      }
    },
    endSession: async () => {
      if (options.sessionCleanupError) {
        throw options.sessionCleanupError;
      }
    }
  });
  t.after(() => {
    Medication.findById = originals.medicationFindById;
    Medication.findOneAndUpdate = originals.medicationFindOneAndUpdate;
    Patient.findOne = originals.patientFindOne;
    Patient.findOneAndUpdate = originals.patientFindOneAndUpdate;
    RefillLog.findOne = originals.refillFindOne;
    RefillLog.prototype.save = originals.refillSave;
    mongoose.startSession = originals.startSession;
  });
};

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
  assert.equal(response.responseAttempts, 1);
});

test("records a refill only after the transaction succeeds", async (t) => {
  configureRefillMocks(t);
  const response = createResponse();

  await refillController.recordRefill({
    body: {
      medicationId,
      quantityAdded: 3,
      requestId: "successful-refill-test"
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.previousStock, 5);
  assert.equal(response.body.quantityAdded, 3);
  assert.equal(response.body.newStock, 8);
  assert.equal(response.responseAttempts, 1);
});

test("reports a reservation conflict without starting a refill transaction", async (t) => {
  configureRefillMocks(t, { reservationConflict: true });
  const response = createResponse();

  await refillController.recordRefill({
    body: {
      medicationId,
      quantityAdded: 3,
      requestId: "reservation-conflict-test"
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 409);
  assert.equal(response.responseAttempts, 1);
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
  assert.equal(response.responseAttempts, 1);
});

test("returns the recorded refill when a transaction error follows its commit", async (t) => {
  configureRefillMocks(t, {
    transactionErrorAfterCallback: new Error("transaction outcome is uncertain")
  });
  const response = createResponse();

  await refillController.recordRefill({
    body: {
      medicationId,
      quantityAdded: 3,
      requestId: "uncertain-commit-test"
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.duplicate, true);
  assert.equal(response.responseAttempts, 1);
});

test("keeps the successful response when ending the session fails", async (t) => {
  const originalConsoleError = console.error;
  const loggedErrors = [];
  console.error = (...args) => loggedErrors.push(args);
  t.after(() => {
    console.error = originalConsoleError;
  });
  configureRefillMocks(t, {
    sessionCleanupError: new Error("sensitive session detail")
  });
  const response = createResponse();

  await refillController.recordRefill({
    body: {
      medicationId,
      quantityAdded: 3,
      requestId: "session-cleanup-test"
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.responseAttempts, 1);
  assert.deepEqual(loggedErrors, [[
    "Failed to end refill transaction session",
    { name: "Error" }
  ]]);
});

test("keeps the successful response and safely logs reservation-release failures", async (t) => {
  const originalConsoleError = console.error;
  const loggedErrors = [];
  console.error = (...args) => loggedErrors.push(args);
  t.after(() => {
    console.error = originalConsoleError;
  });
  configureRefillMocks(t, { releaseFailure: true });
  const response = createResponse();

  await refillController.recordRefill({
    body: {
      medicationId,
      quantityAdded: 3,
      requestId: "reservation-release-test"
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.responseAttempts, 1);
  assert.deepEqual(loggedErrors, [[
    "Failed to release patient refill reservation",
    { name: "Error" }
  ]]);
});
