const mongoose = require("mongoose");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const RefillLog = require("../models/RefillLog");
const { logServerError } = require("../utils/safeLogger");
const {
  releasePatientWrite,
  reservePatientWrite
} = require("../utils/patientWriteGuard");
const { getLowStockMedicationFilter } = require("../utils/refillQuery");
const { isJsonObject, isObjectId } = require("../utils/requestValidation");

const workflowStatuses = ["low-stock", "refill-needed", "refill-ordered"];

const sendError = (res, status, message) =>
  res.status(status).json({ success: false, message });

const createStatusError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const normalizeQuantity = (value) => {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && !value.trim())
  ) {
    return null;
  }
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity > 0
    ? quantity
    : null;
};

const isEligibleMedication = (medication) =>
  !medication.isArchived &&
  medication.status !== "completed" &&
  (medication.status === "active" ||
    medication.status === "paused" ||
    (!medication.status && medication.isActive === true));

const refillWasRecorded = (refill, medicationId, caregiverId, quantityAdded) =>
  refill &&
  refill.medication.toString() === medicationId.toString() &&
  refill.recordedBy.toString() === caregiverId.toString() &&
  refill.quantityAdded === quantityAdded;

const respondWithExistingRefill = (res, refill) =>
  res.status(200).json({
    success: true,
    duplicate: true,
    message: "This refill request was already recorded",
    refill
  });

exports.getRefillAlerts = async (req, res) => {
  try {
    const patients = await Patient.find({
      caregivers: req.user._id
    }).select("_id");

    const patientIds = patients.map((patient) => patient._id);
    const alerts = patientIds.length
      ? await Medication.find(getLowStockMedicationFilter(patientIds))
          .populate("patient", "fullName")
          .sort({ remainingStock: 1, medicineName: 1 })
      : [];

    const responseAlerts = alerts.map((medication) => {
      const alert = medication.toObject();
      alert.refillStatus = ["refill-needed", "refill-ordered"].includes(
        alert.refillStatus
      )
        ? alert.refillStatus
        : "low-stock";
      alert.isUrgent =
        alert.remainingStock === 0 ||
        alert.remainingStock <= alert.lowStockThreshold / 2;
      return alert;
    });

    return res.status(200).json({
      success: true,
      count: responseAlerts.length,
      alerts: responseAlerts
    });
  } catch (error) {
    logServerError("Failed to retrieve refill alerts", error);
    return sendError(res, 500, "Failed to retrieve refill alerts");
  }
};

exports.updateRefillStatus = async (req, res) => {
  try {
    const { medicationId } = req.params;
    if (!isJsonObject(req.body)) {
      return sendError(res, 400, "Request body must be an object");
    }
    const { refillStatus } = req.body;
    if (!isObjectId(medicationId)) {
      return sendError(res, 400, "Invalid medication ID");
    }
    if (!workflowStatuses.includes(refillStatus)) {
      return sendError(res, 400, "Choose a valid refill workflow status");
    }

    const medication = await Medication.findById(medicationId);
    if (!medication) {
      return sendError(res, 404, "Medication not found");
    }
    const patient = await Patient.findOne({
      _id: medication.patient,
      caregivers: req.user._id
    }).select("_id");
    if (!patient) {
      return sendError(res, 404, "Medication not found");
    }
    if (!isEligibleMedication(medication)) {
      return sendError(
        res,
        409,
        "Only active or paused medications can have refill status updated"
      );
    }
    if (medication.remainingStock > medication.lowStockThreshold) {
      return sendError(
        res,
        409,
        "Refill workflow status can only be changed while stock is at or below its threshold"
      );
    }

    const token = await reservePatientWrite(patient._id, req.user._id);
    if (!token) {
      return sendError(
        res,
        409,
        "This patient is being deleted and refill status cannot be changed."
      );
    }

    let updatedMedication;
    let operationError;
    try {
      updatedMedication = await Medication.findOneAndUpdate(
        {
          _id: medicationId,
          patient: patient._id,
          isArchived: { $ne: true },
          $or: [
            { status: { $in: ["active", "paused"] } },
            { status: { $in: [null] }, isActive: true }
          ],
          $expr: {
            $lte: ["$remainingStock", "$lowStockThreshold"]
          }
        },
        { $set: { refillStatus } },
        { new: true, runValidators: true }
      );
      if (!updatedMedication) {
        operationError = createStatusError(
          409,
          "Medication status or inventory changed. Refresh and try again."
        );
      }
    } catch (error) {
      operationError = error;
    } finally {
      await releasePatientWrite(patient._id, token);
    }

    if (operationError) {
      if (operationError.status) {
        return sendError(res, operationError.status, operationError.message);
      }
      throw operationError;
    }

    return res.status(200).json({
      success: true,
      message: "Refill status updated",
      medication: updatedMedication
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return sendError(res, 400, "Invalid refill data");
    }
    logServerError("Failed to update refill status", error);
    return sendError(res, 500, "Failed to update refill status");
  }
};

exports.recordRefill = async (req, res) => {
  try {
    if (!isJsonObject(req.body)) {
      return sendError(res, 400, "Request body must be an object");
    }
    const { medicationId, quantityAdded, requestId } = req.body;
    if (!isObjectId(medicationId)) {
      return sendError(res, 400, "A valid medication ID is required");
    }

    const quantity = normalizeQuantity(quantityAdded);
    if (quantity === null) {
      return sendError(res, 400, "Refill quantity must be a positive integer");
    }
    if (
      typeof requestId !== "string" ||
      requestId.trim().length < 8 ||
      requestId.trim().length > 128
    ) {
      return sendError(res, 400, "A valid refill request ID is required");
    }
    const normalizedRequestId = requestId.trim();

    const medication = await Medication.findById(medicationId);
    if (!medication) {
      return sendError(res, 404, "Medication not found");
    }
    const patient = await Patient.findOne({
      _id: medication.patient,
      caregivers: req.user._id
    }).select("_id");
    if (!patient) {
      return sendError(res, 404, "Medication not found");
    }
    if (!isEligibleMedication(medication)) {
      return sendError(
        res,
        409,
        "Only active or paused medications can be refilled"
      );
    }

    const priorRefill = await RefillLog.findOne({
      requestId: normalizedRequestId
    });
    if (priorRefill) {
      if (
        refillWasRecorded(
          priorRefill,
          medicationId,
          req.user._id,
          quantity
        )
      ) {
        return respondWithExistingRefill(res, priorRefill);
      }
      return sendError(res, 409, "This refill request ID has already been used");
    }

    const token = await reservePatientWrite(patient._id, req.user._id);
    if (!token) {
      return sendError(
        res,
        409,
        "This patient is being deleted and medication inventory cannot be changed."
      );
    }

    let session;
    let result;
    let transactionError;
    let duplicateConflict = false;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        const existingRefill = await RefillLog.findOne({
          requestId: normalizedRequestId
        }).session(session);
        if (existingRefill) {
          if (
            !refillWasRecorded(
              existingRefill,
              medicationId,
              req.user._id,
              quantity
            )
          ) {
            throw createStatusError(
              409,
              "This refill request ID has already been used"
            );
          }
          result = { refill: existingRefill, duplicate: true };
          return;
        }

        const updatedMedication = await Medication.findOneAndUpdate(
          {
            _id: medicationId,
            patient: patient._id,
            isArchived: { $ne: true },
            $or: [
              { status: { $in: ["active", "paused"] } },
              { status: { $in: [null] }, isActive: true }
            ],
            remainingStock: {
              $lte: Number.MAX_SAFE_INTEGER - quantity
            }
          },
          {
            $inc: { remainingStock: quantity },
            $set: { refillStatus: "refilled" }
          },
          { new: true, runValidators: true, session }
        );
        if (!updatedMedication) {
          throw createStatusError(
            409,
            "Medication status or inventory changed. Refresh and try again."
          );
        }

        const refill = new RefillLog({
          medication: medicationId,
          patient: patient._id,
          previousStock: updatedMedication.remainingStock - quantity,
          quantityAdded: quantity,
          newStock: updatedMedication.remainingStock,
          recordedBy: req.user._id,
          requestId: normalizedRequestId,
          status: "refilled"
        });
        await refill.save({ session });
        result = { refill, medication: updatedMedication, duplicate: false };
      });
    } catch (error) {
      transactionError = error;
      if (!error.status) {
        try {
          const existingRefill = await RefillLog.findOne({
            requestId: normalizedRequestId
          });
          if (existingRefill) {
            if (
              refillWasRecorded(
                existingRefill,
                medicationId,
                req.user._id,
                quantity
              )
            ) {
              result = { refill: existingRefill, duplicate: true };
            } else {
              duplicateConflict = true;
            }
          } else if (error.code === 11000) {
            duplicateConflict = true;
          }
        } catch (lookupError) {
          logServerError(
            "Failed to verify refill after transaction error",
            lookupError
          );
        }
      }
    } finally {
      if (session) {
        try {
          await session.endSession();
        } catch (cleanupError) {
          logServerError("Failed to end refill transaction session", cleanupError);
        }
      }
      try {
        await releasePatientWrite(patient._id, token);
      } catch (cleanupError) {
        logServerError("Failed to release patient refill reservation", cleanupError);
      }
    }

    if (result?.duplicate) {
      return respondWithExistingRefill(res, result.refill);
    }
    if (duplicateConflict) {
      return sendError(res, 409, "This refill request ID has already been used");
    }
    if (transactionError?.status) {
      return sendError(res, transactionError.status, transactionError.message);
    }
    if (transactionError) {
      throw transactionError;
    }
    if (!result) {
      throw new Error("Refill transaction completed without a result");
    }

    return res.status(201).json({
      success: true,
      message: "Refill recorded successfully",
      refill: result.refill,
      medication: result.medication,
      previousStock: result.refill.previousStock,
      quantityAdded: result.refill.quantityAdded,
      newStock: result.refill.newStock
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return sendError(res, 400, "Invalid refill data");
    }
    logServerError("Failed to record refill", error);
    return sendError(res, 500, "Failed to record refill");
  }
};

exports.getRefillHistory = async (req, res) => {
  try {
    const { patientId } = req.query;
    let patientIds;

    if (patientId) {
      if (!isObjectId(patientId)) {
        return sendError(res, 400, "Invalid patient ID");
      }
      const patient = await Patient.findOne({
        _id: patientId,
        caregivers: req.user._id
      }).select("_id");
      if (!patient) {
        return sendError(res, 404, "Patient not found or access denied");
      }
      patientIds = [patient._id];
    } else {
      const patients = await Patient.find({
        caregivers: req.user._id
      }).select("_id");
      patientIds = patients.map((patient) => patient._id);
    }

    const refills = patientIds.length
      ? await RefillLog.find({ patient: { $in: patientIds } })
          .populate("medication", "medicineName dosage")
          .populate("patient", "fullName")
          .populate("recordedBy", "name")
          .sort({ refillDate: -1, _id: -1 })
          .limit(100)
      : [];

    return res.status(200).json({
      success: true,
      count: refills.length,
      refills
    });
  } catch (error) {
    logServerError("Failed to retrieve refill history", error);
    return sendError(res, 500, "Failed to retrieve refill history");
  }
};
