const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const DoseLog = require("../models/DoseLog");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const doseController = require("../controllers/doseController");

const medicationId = "507f1f77bcf86cd799439011";
const patientId = "507f1f77bcf86cd799439012";
const caregiverId = "507f1f77bcf86cd799439013";
const utcDate = (offsetDays = 0) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
};
const requestBody = {
  medicationId,
  scheduledDate: utcDate(),
  timeSlot: "Morning"
};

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

const stubDoseTransaction = (t, options = {}) => {
  const originals = {
    patientFindOneAndUpdate: Patient.findOneAndUpdate,
    medicationFindOneAndUpdate: Medication.findOneAndUpdate,
    medicationUpdateOne: Medication.updateOne,
    doseSave: DoseLog.prototype.save,
    startSession: mongoose.startSession
  };
  let remainingStock = 4;
  let patientWriteCalls = 0;
  const transactionSession = {
    id: "test-session",
    withTransaction: async (operation) => {
      const previousStock = remainingStock;
      try {
        await operation();
      } catch (error) {
        remainingStock = previousStock;
        throw error;
      }
    },
    endSession: async () => {
      if (options.sessionCleanupError) {
        throw options.sessionCleanupError;
      }
    }
  };
  let stockReserved = false;
  Medication.findOneAndUpdate = async (_filter, _update, updateOptions) => {
    assert.equal(updateOptions.session, transactionSession);
    stockReserved = true;
    remainingStock -= 1;
    return {
      remainingStock,
      lowStockThreshold: 1
    };
  };
  Patient.findOneAndUpdate = async () => {
    patientWriteCalls += 1;
    if (patientWriteCalls > 1 && options.reservationReleaseError) {
      throw options.reservationReleaseError;
    }
    return { _id: patientId };
  };
  Medication.updateOne = async () => {
    assert.fail("transaction rollback must replace compensating stock writes");
  };
  DoseLog.prototype.save = async function saveDose(saveOptions) {
    assert.equal(saveOptions.session, transactionSession);
    if (options.saveError) {
      throw options.saveError;
    }
    return this;
  };
  mongoose.startSession = async () => transactionSession;
  t.after(() => {
    Patient.findOneAndUpdate = originals.patientFindOneAndUpdate;
    Medication.findOneAndUpdate = originals.medicationFindOneAndUpdate;
    Medication.updateOne = originals.medicationUpdateOne;
    DoseLog.prototype.save = originals.doseSave;
    mongoose.startSession = originals.startSession;
  });
  return {
    didReserveStock: () => stockReserved,
    getRemainingStock: () => remainingStock,
    didReleaseReservation: () => patientWriteCalls > 1
  };
};

test("records a dose and decrements stock within one transaction", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  const transaction = stubDoseTransaction(t);
  const response = createResponse();

  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: utcDate() },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.remainingStock, 3);
  assert.equal(response.responseAttempts, 1);
  assert.equal(transaction.didReserveStock(), true);
  assert.equal(transaction.getRemainingStock(), 3);
});

test("rejects an already-recorded dose before reserving inventory", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  DoseLog.exists = async () => true;

  const response = createResponse();
  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: utcDate() },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 409);
  assert.equal(response.body.message, "This dose has already been recorded");
  assert.equal(response.responseAttempts, 1);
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
  assert.equal(response.responseAttempts, 1);
});

test("does not use a compensating stock write when the dose log rejects a duplicate", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  const transaction = stubDoseTransaction(t, {
    saveError: Object.assign(new Error("duplicate key"), { code: 11000 })
  });
  const response = createResponse();
  await doseController.recordDose({
    body: requestBody,
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 409);
  assert.equal(response.body.message, "This dose has already been recorded");
  assert.equal(response.responseAttempts, 1);
  assert.equal(transaction.didReserveStock(), true);
  assert.equal(transaction.getRemainingStock(), 4);
});

test("rolls the stock decrement back when dose-log creation fails", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  const transaction = stubDoseTransaction(t, {
    saveError: new Error("dose log write failed")
  });
  const response = createResponse();

  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: utcDate() },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 500);
  assert.equal(response.body.success, false);
  assert.equal(response.responseAttempts, 1);
  assert.equal(transaction.didReserveStock(), true);
  assert.equal(transaction.getRemainingStock(), 4);
});

test("keeps the successful response when transaction and reservation cleanup fail", async (t) => {
  const originalConsoleError = console.error;
  const loggedErrors = [];
  console.error = (...args) => loggedErrors.push(args);
  t.after(() => {
    console.error = originalConsoleError;
  });
  stubRecordingPrerequisites(t, activeMedication());
  const transaction = stubDoseTransaction(t, {
    sessionCleanupError: new Error("session cleanup detail"),
    reservationReleaseError: new Error("reservation cleanup detail")
  });
  const response = createResponse();

  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: utcDate() },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.responseAttempts, 1);
  assert.equal(transaction.didReleaseReservation(), true);
  assert.deepEqual(loggedErrors, [
    ["Failed to end dose transaction session", { name: "Error" }],
    ["Failed to release patient dose reservation", { name: "Error" }]
  ]);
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
    [utcDate(), "Midnight"],
    ["2026-02-30", "Morning"]
  ]) {
    const response = createResponse();
    await doseController.recordDose({
      body: { ...requestBody, scheduledDate, timeSlot },
      user: { _id: caregiverId }
    }, response);
    assert.equal(response.statusCode, 400);
    assert.equal(response.responseAttempts, 1);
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
  const yesterday = utcDate(-1);
  medication.startDate = new Date(`${yesterday}T00:00:00.000Z`);
  medication.endDate = new Date(`${yesterday}T00:00:00.000Z`);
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
    body: { ...requestBody, scheduledDate: utcDate() },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.message,
    "This date or time slot is not scheduled for the medication"
  );
});

test("rejects a future dose date before database access", async (t) => {
  const originalFindById = Medication.findById;
  Medication.findById = async () => {
    assert.fail("future dose dates must be rejected before medication lookup");
  };
  t.after(() => {
    Medication.findById = originalFindById;
  });
  const response = createResponse();

  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: utcDate(1) },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.message,
    "Future dates cannot be recorded as taken doses"
  );
  assert.equal(response.responseAttempts, 1);
});

test("accepts a current-day dose", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  stubDoseTransaction(t);
  const response = createResponse();

  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: utcDate() },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.responseAttempts, 1);
});

test("accepts a valid historical dose backfill", async (t) => {
  stubRecordingPrerequisites(t, activeMedication());
  stubDoseTransaction(t);
  const response = createResponse();

  await doseController.recordDose({
    body: { ...requestBody, scheduledDate: utcDate(-2) },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.responseAttempts, 1);
});
