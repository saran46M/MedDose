const test = require("node:test");
const assert = require("node:assert/strict");
const DoseLog = require("../models/DoseLog");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const patientController = require("../controllers/patientController");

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

test("retained medication or dose history prevents patient deletion and releases its lock", async (t) => {
  const originals = {
    patientFindOne: Patient.findOne,
    patientFindOneAndUpdate: Patient.findOneAndUpdate,
    patientFindOneAndDelete: Patient.findOneAndDelete,
    patientUpdateOne: Patient.updateOne,
    medicationExists: Medication.exists,
    doseExists: DoseLog.exists
  };
  let deletionLock;
  let lockReleased = false;
  Patient.findOne = async () => ({ _id: patientId });
  Patient.findOneAndUpdate = async (_filter, update) => {
    if (update.$set?.deletionLock) {
      deletionLock = update.$set.deletionLock;
      return { _id: patientId };
    }
    return { _id: patientId };
  };
  Patient.findOneAndDelete = async () => {
    assert.fail("patients with retained records must not be deleted");
  };
  Patient.updateOne = async (_filter, update) => {
    lockReleased = update.$set.deletionLock === null;
    return { matchedCount: 1 };
  };
  t.after(() => {
    Patient.findOne = originals.patientFindOne;
    Patient.findOneAndUpdate = originals.patientFindOneAndUpdate;
    Patient.findOneAndDelete = originals.patientFindOneAndDelete;
    Patient.updateOne = originals.patientUpdateOne;
    Medication.exists = originals.medicationExists;
    DoseLog.exists = originals.doseExists;
  });

  for (const retainedRecord of ["medication", "dose"]) {
    deletionLock = undefined;
    lockReleased = false;
    Medication.exists = async () => retainedRecord === "medication";
    DoseLog.exists = async () => retainedRecord === "dose";
    const response = createResponse();
    await patientController.deletePatient({
      params: { patientId },
      user: { _id: caregiverId }
    }, response);

    assert.equal(response.statusCode, 409);
    assert.ok(deletionLock);
    assert.equal(lockReleased, true);
  }
});
