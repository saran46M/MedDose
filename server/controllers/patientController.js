
const Patient = require("../models/Patient");
const Medication = require("../models/Medication");
const DoseLog = require("../models/DoseLog");
const { logServerError } = require("../utils/safeLogger");
const {
  isJsonObject,
  isObjectId
} = require("../utils/requestValidation");
const {
  acquirePatientDeletionLock,
  releasePatientDeletionLock
} = require("../utils/patientWriteGuard");

const validateDateOfBirth = (value) => {
  if (value === undefined || value === null || value === "") {
    return { valid: true, date: null };
  }

  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { valid: false };
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value ||
    date > new Date()
  ) {
    return { valid: false };
  }

  return { valid: true, date };
};

const findAccessiblePatient = (patientId, caregiverId) =>
  Patient.findOne({
    _id: patientId,
    caregivers: caregiverId
  });

const handleServerError = (res, message, error) => {
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid patient data"
    });
  }

  logServerError(message, error);
  return res.status(500).json({
    success: false,
    message
  });
};

exports.createPatient = async (req, res) => {
  try {
    const body = isJsonObject(req.body) ? req.body : {};
    const fullName =
      typeof body.fullName === "string" ? body.fullName.trim() : "";

    if (fullName.length < 2 || fullName.length > 80) {
      return res.status(400).json({
        success: false,
        message: "Patient name must be between 2 and 80 characters"
      });
    }

    const dateOfBirth = validateDateOfBirth(body.dateOfBirth);
    if (!dateOfBirth.valid) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date of birth that is not in the future"
      });
    }

    const patient = await Patient.create({
      fullName,
      dateOfBirth: dateOfBirth.date,
      createdBy: req.user._id,
      caregivers: [req.user._id]
    });

    return res.status(201).json({
      success: true,
      message: "Patient profile created successfully",
      patient
    });
  } catch (error) {
    return handleServerError(res, "Failed to create patient", error);
  }
};

exports.getPatients = async (req, res) => {
  try {
    const patients = await Patient.find({
      caregivers: req.user._id
    })
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: patients.length,
      patients
    });
  } catch (error) {
    return handleServerError(res, "Failed to fetch patients", error);
  }
};

exports.getPatient = async (req, res) => {
  try {
    const { patientId } = req.params;

    if (!isObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID"
      });
    }

    const patient = await findAccessiblePatient(patientId, req.user._id)
      .populate("createdBy", "name email");

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found or access denied"
      });
    }

    return res.status(200).json({
      success: true,
      patient
    });
  } catch (error) {
    return handleServerError(res, "Failed to fetch patient", error);
  }
};

exports.updatePatient = async (req, res) => {
  try {
    const { patientId } = req.params;

    if (!isObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID"
      });
    }

    const patient = await findAccessiblePatient(patientId, req.user._id);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found or access denied"
      });
    }

    const body = isJsonObject(req.body) ? req.body : {};
    const allowedFields = ["fullName", "dateOfBirth"];
    const hasAllowedField = allowedFields.some(
      (field) => body[field] !== undefined
    );

    if (!hasAllowedField) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one patient field to update"
      });
    }

    if (body.fullName !== undefined) {
      const fullName =
        typeof body.fullName === "string" ? body.fullName.trim() : "";
      if (fullName.length < 2 || fullName.length > 80) {
        return res.status(400).json({
          success: false,
          message: "Patient name must be between 2 and 80 characters"
        });
      }
      patient.fullName = fullName;
    }

    if (body.dateOfBirth !== undefined) {
      const dateOfBirth = validateDateOfBirth(body.dateOfBirth);
      if (!dateOfBirth.valid) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid date of birth that is not in the future"
        });
      }
      patient.dateOfBirth = dateOfBirth.date;
    }

    await patient.save();
    return res.status(200).json({
      success: true,
      message: "Patient updated successfully",
      patient
    });
  } catch (error) {
    return handleServerError(res, "Failed to update patient", error);
  }
};

exports.deletePatient = async (req, res) => {
  let responseStatus = 500;
  let responseBody;
  let patient;
  let deletionLock;
  let deleted = false;
  let operationError;
  let cleanupError;

  try {
    const { patientId } = req.params;

    if (!isObjectId(patientId)) {
      responseStatus = 400;
      responseBody = {
        success: false,
        message: "Invalid patient ID"
      };
    } else {
      patient = await findAccessiblePatient(patientId, req.user._id);
      if (!patient) {
        responseStatus = 404;
        responseBody = {
          success: false,
          message: "Patient not found or access denied"
        };
      } else {
        deletionLock = await acquirePatientDeletionLock(
          patient._id,
          req.user._id
        );

        if (!deletionLock) {
          const stillAccessible = await findAccessiblePatient(
            patient._id,
            req.user._id
          );
          responseStatus = stillAccessible ? 409 : 404;
          responseBody = {
            success: false,
            message: stillAccessible
              ? "This patient is being updated and cannot be deleted."
              : "Patient not found or access denied"
          };
        } else {
          const [hasMedication, hasDoseHistory] = await Promise.all([
            Medication.exists({ patient: patient._id }),
            DoseLog.exists({ patient: patient._id })
          ]);

          if (hasMedication || hasDoseHistory) {
            responseStatus = 409;
            responseBody = {
              success: false,
              message:
                "This patient has retained medication records, including archived medications, or dose history and cannot be deleted. Retained history must not be purged."
            };
          } else {
            const deletedPatient = await Patient.findOneAndDelete({
              _id: patient._id,
              caregivers: req.user._id,
              deletionLock,
              $or: [
                { pendingWriteTokens: { $size: 0 } },
                { pendingWriteTokens: { $exists: false } }
              ]
            });

            if (!deletedPatient) {
              responseStatus = 409;
              responseBody = {
                success: false,
                message: "This patient is being updated and cannot be deleted."
              };
            } else {
              deleted = true;
              responseStatus = 200;
              responseBody = {
                success: true,
                message: "Patient deleted successfully"
              };
            }
          }
        }
      }
    }
  } catch (error) {
    operationError = error;
  } finally {
    if (deletionLock && !deleted) {
      try {
        await releasePatientDeletionLock(patient._id, deletionLock);
      } catch (error) {
        logServerError("Failed to release patient deletion lock", error);
        cleanupError = error;
      }
    }
  }

  if (cleanupError) {
    return handleServerError(
      res,
      "Failed to release patient deletion lock",
      cleanupError
    );
  }

  if (operationError) {
    return handleServerError(res, "Failed to delete patient", operationError);
  }

  return res.status(responseStatus).json(responseBody);
};
