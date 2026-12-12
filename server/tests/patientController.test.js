const test = require("node:test");
const assert = require("node:assert/strict");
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

const replaceForTest = (t, target, key, implementation) => {
  const original = target[key];
  target[key] = implementation;
  t.after(() => {
    target[key] = original;
  });
};

test("creates a patient scoped to the logged-in caregiver", async (t) => {
  let createdPatient;
  replaceForTest(t, Patient, "create", async (input) => {
    createdPatient = input;
    return { _id: patientId, ...input };
  });

  const response = createResponse();
  await patientController.createPatient({
    body: {
      fullName: "  Alex Patient  ",
      dateOfBirth: "2010-03-15",
      caregivers: ["another-caregiver"]
    },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(createdPatient.fullName, "Alex Patient");
  assert.equal(createdPatient.createdBy, caregiverId);
  assert.deepEqual(createdPatient.caregivers, [caregiverId]);
  assert.equal(createdPatient.dateOfBirth.toISOString(), "2010-03-15T00:00:00.000Z");
});

test("rejects an impossible date of birth before creating a patient", async (t) => {
  replaceForTest(t, Patient, "create", async () => {
    assert.fail("invalid date of birth must not create a patient");
  });

  const response = createResponse();
  await patientController.createPatient({
    body: { fullName: "Alex Patient", dateOfBirth: "2024-02-30" },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 400);
});

test("lists only patients associated with the authenticated caregiver", async (t) => {
  const patients = [{ _id: patientId, fullName: "Alex Patient" }];
  let query;
  replaceForTest(t, Patient, "find", (filter) => {
    query = filter;
    return {
      populate: (path, projection) => {
        assert.equal(path, "createdBy");
        assert.equal(projection, "name email");
        return {
          sort: async (sort) => {
            assert.deepEqual(sort, { createdAt: -1 });
            return patients;
          }
        };
      }
    };
  });

  const response = createResponse();
  await patientController.getPatients({
    user: { _id: caregiverId }
  }, response);

  assert.deepEqual(query, { caregivers: caregiverId });
  assert.deepEqual(response.body.patients, patients);
});

test("updates an accessible patient and rejects malformed patient IDs", async (t) => {
  let query;
  let saved = false;
  const patient = {
    _id: patientId,
    fullName: "Old Name",
    save: async () => {
      saved = true;
    }
  };
  replaceForTest(t, Patient, "findOne", (filter) => {
    query = filter;
    return patient;
  });

  const response = createResponse();
  await patientController.updatePatient({
    params: { patientId },
    body: { fullName: "New Name" },
    user: { _id: caregiverId }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(query, { _id: patientId, caregivers: caregiverId });
  assert.equal(patient.fullName, "New Name");
  assert.equal(saved, true);

  const invalidResponse = createResponse();
  await patientController.updatePatient({
    params: { patientId: "invalid-id" },
    body: { fullName: "New Name" },
    user: { _id: caregiverId }
  }, invalidResponse);
  assert.equal(invalidResponse.statusCode, 400);
});
