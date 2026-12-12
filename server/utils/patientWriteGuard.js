const mongoose = require("mongoose");
const Patient = require("../models/Patient");

const createToken = () => new mongoose.Types.ObjectId().toString();

const reservePatientWrite = async (patientId, caregiverId) => {
  const token = createToken();
  const patient = await Patient.findOneAndUpdate(
    {
      _id: patientId,
      caregivers: caregiverId,
      deletionLock: null
    },
    {
      $addToSet: { pendingWriteTokens: token }
    },
    { new: true }
  );

  return patient ? token : null;
};

const releasePatientWrite = async (patientId, token) => {
  const patient = await Patient.findOneAndUpdate(
    {
      _id: patientId,
      pendingWriteTokens: token
    },
    {
      $pull: { pendingWriteTokens: token }
    },
    { new: true }
  );

  if (!patient) {
    throw new Error("Patient write reservation could not be released");
  }
};

const acquirePatientDeletionLock = async (patientId, caregiverId) => {
  const token = createToken();
  const patient = await Patient.findOneAndUpdate(
    {
      _id: patientId,
      caregivers: caregiverId,
      deletionLock: null,
      $or: [
        { pendingWriteTokens: { $size: 0 } },
        { pendingWriteTokens: { $exists: false } }
      ]
    },
    {
      $set: { deletionLock: token }
    },
    { new: true }
  );

  return patient ? token : null;
};

const releasePatientDeletionLock = async (patientId, token) => {
  const result = await Patient.updateOne(
    {
      _id: patientId,
      deletionLock: token
    },
    {
      $set: { deletionLock: null }
    }
  );

  if (result.matchedCount !== 1) {
    throw new Error("Patient deletion lock could not be released");
  }
};

module.exports = {
  acquirePatientDeletionLock,
  releasePatientDeletionLock,
  releasePatientWrite,
  reservePatientWrite
};
