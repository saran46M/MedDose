const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const DoseLog = require("../models/DoseLog");
const { logServerError } = require("../utils/safeLogger");
const {
  releasePatientWrite,
  reservePatientWrite
} = require("../utils/patientWriteGuard");
const {
  isJsonObject,
  isObjectId
} = require("../utils/requestValidation");
const { normalizeFrequency } = require("../utils/medicationSchedule");

const medicationCategories = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Liquid",
  "Injection",
  "Topical",
  "Inhaler",
  "Other"
];
const medicationTimes = ["Morning", "Afternoon", "Night"];

const sendError = (res, status, message) =>
  res.status(status).json({ success: false, message });

const handleError = (res, message, error) => {
  if (error.name === "ValidationError" || error.name === "CastError") {
    return sendError(res, 400, "Invalid medication data");
  }

  logServerError(message, error);
  return sendError(res, 500, message);
};

const parseDate = (value) => {
  if (value === null || value === "") {
    return { valid: true, date: null };
  }

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return { valid: false };
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return { valid: false };
  }

  return { valid: true, date };
};

const parseNonNegativeNumber = (value) => {
  if (value === "" || value === null || value === undefined) {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
};

const parsePositiveNumber = (value) => {
  if (value === "" || value === null || value === undefined) {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};

const normalizeMedicationInput = (body, medication, isCreate) => {
  const input = {};
  if (
    !isCreate &&
    ["inventoryQuantity", "remainingStock", "totalStock"].some(
      (field) => body[field] !== undefined
    )
  ) {
    return {
      error: "Update inventory separately using an inventory adjustment"
    };
  }

  const name = body.name ?? body.medicineName;
  if (name !== undefined) {
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
      return { error: "Medication name must be between 2 and 100 characters" };
    }
    input.medicineName = name.trim();
  } else if (isCreate) {
    return { error: "Medication name is required" };
  }

  if (body.category !== undefined) {
    if (!medicationCategories.includes(body.category)) {
      return { error: "Please select a valid medication category" };
    }
    input.category = body.category;
  } else if (isCreate) {
    input.category = "Other";
  }

  if (body.dosageAmount !== undefined || body.dosageUnit !== undefined) {
    const amount = parsePositiveNumber(
      body.dosageAmount !== undefined
        ? body.dosageAmount
        : medication?.dosageAmount
    );
    const unit =
      body.dosageUnit !== undefined
        ? body.dosageUnit
        : medication?.dosageUnit;
    if (amount === null || typeof unit !== "string" || !unit.trim() || unit.trim().length > 30) {
      return { error: "Provide a valid dosage amount and unit" };
    }
    input.dosageAmount = amount;
    input.dosageUnit = unit.trim();
    input.dosage = `${amount} ${unit.trim()}`;
  } else if (body.dosage !== undefined) {
    if (typeof body.dosage !== "string" || !body.dosage.trim() || body.dosage.trim().length > 100) {
      return { error: "Provide a valid dosage" };
    }
    input.dosage = body.dosage.trim();
  } else if (isCreate) {
    return { error: "Dosage amount and unit are required" };
  }

  if (body.frequency !== undefined) {
    if (typeof body.frequency !== "string" || !body.frequency.trim() || body.frequency.trim().length > 50) {
      return { error: "Provide a valid medication frequency" };
    }
    const frequency = normalizeFrequency(body.frequency);
    if (!frequency) {
      return {
        error: "Only Daily medication frequency is currently supported"
      };
    }
    input.frequency = frequency;
  } else if (isCreate) {
    input.frequency = "Daily";
  }

  const schedule = body.scheduledTimes ?? body.schedule;
  if (schedule !== undefined) {
    if (
      !Array.isArray(schedule) ||
      schedule.length === 0 ||
      schedule.some((time) => !medicationTimes.includes(time)) ||
      new Set(schedule).size !== schedule.length
    ) {
      return { error: "Choose one or more valid, unique scheduled times" };
    }
    input.schedule = schedule;
  } else if (isCreate) {
    return { error: "At least one scheduled time is required" };
  }

  if (body.startDate !== undefined) {
    const startDate = parseDate(body.startDate);
    if (!startDate.valid || !startDate.date) {
      return { error: "A valid medication start date is required" };
    }
    input.startDate = startDate.date;
  } else if (isCreate) {
    input.startDate = new Date();
  }

  if (body.endDate !== undefined) {
    const endDate = parseDate(body.endDate);
    if (!endDate.valid) {
      return { error: "Please provide a valid medication end date" };
    }
    input.endDate = endDate.date;
  }

  const inventoryValue = isCreate
    ? body.inventoryQuantity !== undefined
      ? body.inventoryQuantity
      : body.remainingStock !== undefined
        ? body.remainingStock
        : body.totalStock
    : undefined;
  if (inventoryValue !== undefined) {
    const inventory = parseNonNegativeNumber(inventoryValue);
    if (inventory === null) {
      return { error: "Inventory quantity must be a non-negative number" };
    }
    input.remainingStock = inventory;
    if (isCreate) {
      input.totalStock = inventory;
    }
  } else if (isCreate) {
    return { error: "Initial inventory quantity is required" };
  }

  const thresholdValue =
    body.refillThreshold !== undefined
      ? body.refillThreshold
      : body.lowStockThreshold;
  if (thresholdValue !== undefined) {
    const threshold = parseNonNegativeNumber(thresholdValue);
    if (threshold === null) {
      return { error: "Refill threshold must be a non-negative number" };
    }
    input.lowStockThreshold = threshold;
  } else if (isCreate) {
    input.lowStockThreshold = 5;
  }

  if (body.instructions !== undefined) {
    if (typeof body.instructions !== "string" || body.instructions.length > 1000) {
      return { error: "Instructions must be 1000 characters or fewer" };
    }
    input.instructions = body.instructions.trim();
  }

  if (body.unitsPerDose !== undefined) {
    const units = parsePositiveNumber(body.unitsPerDose);
    if (units === null) {
      return { error: "Units per dose must be greater than zero" };
    }
    input.unitsPerDose = units;
  } else if (isCreate) {
    input.unitsPerDose = 1;
  }

  if (body.status !== undefined) {
    if (!["active", "paused", "completed"].includes(body.status)) {
      return { error: "Please choose a valid medication status" };
    }
    input.status = body.status;
    input.isActive = body.status === "active";
  } else if (typeof body.isActive === "boolean") {
    input.status = body.isActive ? "active" : "paused";
    input.isActive = body.isActive;
  } else if (isCreate) {
    input.status = "active";
  }

  const startDate = input.startDate || medication?.startDate;
  const endDate =
    input.endDate !== undefined ? input.endDate : medication?.endDate;
  if (startDate && endDate && endDate < startDate) {
    return { error: "End date must be on or after the start date" };
  }

  return { input };
};

const runReservedWrite = async (patientId, token, operation) => {
  let value;
  let operationError;
  let cleanupError;

  try {
    value = await operation();
  } catch (error) {
    operationError = error;
  }

  try {
    await releasePatientWrite(patientId, token);
  } catch (error) {
    cleanupError = error;
  }

  return { value, operationError, cleanupError };
};

const sendReservedWriteError = (res, message, result) => {
  if (result.cleanupError) {
    logServerError(
      "Failed to release patient write reservation",
      result.cleanupError
    );
    if (result.operationError) {
      logServerError(message, result.operationError);
    }
    return sendError(
      res,
      500,
      "The medication operation could not safely finish cleanup. Please contact support before retrying."
    );
  }

  if (result.operationError) {
    return handleError(res, message, result.operationError);
  }
  return null;
};

exports.createMedication = async (req, res) => {
  try {
    if (!isJsonObject(req.body)) {
      return sendError(res, 400, "Request body must be an object");
    }
    const body = req.body;
    const patientId = body.patientId || body.patient;
    if (!isObjectId(patientId)) {
      return sendError(res, 400, "A valid patient ID is required");
    }

    const normalized = normalizeMedicationInput(body, null, true);
    if (normalized.error) {
      return sendError(res, 400, normalized.error);
    }

    const patient = await Patient.findOne({
      _id: patientId,
      caregivers: req.user._id
    });
    if (!patient) {
      return sendError(res, 404, "Patient not found or access denied");
    }

    const token = await reservePatientWrite(patient._id, req.user._id);
    if (!token) {
      return sendError(
        res,
        409,
        "This patient is being deleted and cannot receive medication."
      );
    }

    const result = await runReservedWrite(patient._id, token, () =>
      Medication.create({
        ...normalized.input,
        patient: patient._id,
        createdBy: req.user._id
      })
    );
    const reservationError = sendReservedWriteError(
      res,
      "Failed to add medication",
      result
    );
    if (reservationError) {
      return reservationError;
    }

    return res.status(201).json({
      success: true,
      message: "Medication added successfully",
      medication: result.value
    });
  } catch (error) {
    return handleError(res, "Failed to add medication", error);
  }
};

exports.getMedications = async (req, res) => {
  try {
    let patientIds;
    const requestedPatientId = req.query.patientId || req.params.patientId;
    if (requestedPatientId) {
      if (!isObjectId(requestedPatientId)) {
        return sendError(res, 400, "Invalid patient ID");
      }

      const patient = await Patient.findOne({
        _id: requestedPatientId,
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

    const medications = patientIds.length
      ? await Medication.find({
          patient: { $in: patientIds },
          isArchived: { $ne: true }
        })
          .populate("patient", "fullName dateOfBirth")
          .sort({ createdAt: -1 })
      : [];

    return res.status(200).json({
      success: true,
      count: medications.length,
      medications
    });
  } catch (error) {
    return handleError(res, "Failed to fetch medications", error);
  }
};

exports.getMedication = async (req, res) => {
  try {
    const { medicationId } = req.params;
    if (!isObjectId(medicationId)) {
      return sendError(res, 400, "Invalid medication ID");
    }

    const medication = await Medication.findById(medicationId)
      .populate("patient", "fullName dateOfBirth");
    if (!medication) {
      return sendError(res, 404, "Medication not found");
    }

    const patientId = medication.patient?._id || medication.patient;
    const patient = await Patient.findOne({
      _id: patientId,
      caregivers: req.user._id
    }).select("_id");
    if (!patient) {
      return sendError(res, 404, "Medication not found");
    }

    return res.status(200).json({
      success: true,
      medication
    });
  } catch (error) {
    return handleError(res, "Failed to fetch medication", error);
  }
};

exports.updateMedication = async (req, res) => {
  try {
    const { medicationId } = req.params;
    if (!isObjectId(medicationId)) {
      return sendError(res, 400, "Invalid medication ID");
    }
    if (!isJsonObject(req.body)) {
      return sendError(res, 400, "Request body must be an object");
    }
    const body = req.body;
    if (body.patientId !== undefined || body.patient !== undefined) {
      return sendError(res, 400, "A medication cannot be reassigned to another patient");
    }

    const medication = await Medication.findById(medicationId);
    if (!medication) {
      return sendError(res, 404, "Medication not found");
    }

    const patient = await Patient.findOne({
      _id: medication.patient,
      caregivers: req.user._id
    });
    if (!patient) {
      return sendError(res, 404, "Medication not found");
    }

    const normalized = normalizeMedicationInput(body, medication, false);
    if (normalized.error) {
      return sendError(res, 400, normalized.error);
    }
    if (!Object.keys(normalized.input).length) {
      return sendError(res, 400, "Provide medication details to update");
    }

    const token = await reservePatientWrite(patient._id, req.user._id);
    if (!token) {
      return sendError(
        res,
        409,
        "This patient is being deleted and cannot be changed right now."
      );
    }

    const result = await runReservedWrite(patient._id, token, async () => {
      const currentMedication = await Medication.findOneAndUpdate(
        {
          _id: medicationId,
          patient: patient._id,
          isArchived: { $ne: true }
        },
        { $set: normalized.input },
        { new: true, runValidators: true }
      );
      if (!currentMedication) {
        const error = new Error("Medication not found");
        error.status = 404;
        throw error;
      }
      return currentMedication;
    });
    if (result.operationError?.status === 404 && !result.cleanupError) {
      return sendError(res, 404, result.operationError.message);
    }

    const reservationError = sendReservedWriteError(
      res,
      "Failed to update medication",
      result
    );
    if (reservationError) {
      return reservationError;
    }

    return res.status(200).json({
      success: true,
      message: "Medication updated successfully",
      medication: result.value
    });
  } catch (error) {
    return handleError(res, "Failed to update medication", error);
  }
};

exports.adjustMedicationInventory = async (req, res) => {
  try {
    const { medicationId } = req.params;
    if (!isObjectId(medicationId)) {
      return sendError(res, 400, "Invalid medication ID");
    }

    const rawAdjustment = req.body?.adjustment;
    if (
      (typeof rawAdjustment !== "number" &&
        (typeof rawAdjustment !== "string" || !rawAdjustment.trim())) ||
      !Number.isFinite(Number(rawAdjustment)) ||
      Number(rawAdjustment) === 0
    ) {
      return sendError(
        res,
        400,
        "Inventory adjustment must be a non-zero number"
      );
    }
    const adjustment = Number(rawAdjustment);

    const medication = await Medication.findById(medicationId);
    if (!medication) {
      return sendError(res, 404, "Medication not found");
    }

    const patient = await Patient.findOne({
      _id: medication.patient,
      caregivers: req.user._id
    });
    if (!patient) {
      return sendError(res, 404, "Medication not found");
    }

    const token = await reservePatientWrite(patient._id, req.user._id);
    if (!token) {
      return sendError(
        res,
        409,
        "This patient is being deleted and medication cannot be changed right now."
      );
    }

    const result = await runReservedWrite(patient._id, token, async () => {
      const currentMedication = await Medication.findOneAndUpdate(
        {
          _id: medicationId,
          patient: patient._id,
          isArchived: { $ne: true },
          remainingStock: {
            $gte: adjustment < 0 ? Math.abs(adjustment) : 0
          }
        },
        {
          $inc: { remainingStock: adjustment }
        },
        {
          new: true,
          runValidators: true
        }
      );

      if (currentMedication) {
        return currentMedication;
      }

      const medicationStillExists = await Medication.exists({
        _id: medicationId,
        patient: patient._id,
        isArchived: { $ne: true }
      });
      const error = new Error(
        medicationStillExists
          ? "Inventory adjustment would make the stock quantity negative"
          : "Medication is archived or no longer available"
      );
      error.status = medicationStillExists ? 409 : 404;
      throw error;
    });

    if ([404, 409].includes(result.operationError?.status) && !result.cleanupError) {
      return sendError(
        res,
        result.operationError.status,
        result.operationError.message
      );
    }

    const reservationError = sendReservedWriteError(
      res,
      "Failed to adjust medication inventory",
      result
    );
    if (reservationError) {
      return reservationError;
    }

    return res.status(200).json({
      success: true,
      message: "Medication inventory adjusted successfully",
      inventoryQuantity: result.value.remainingStock,
      medication: result.value
    });
  } catch (error) {
    return handleError(res, "Failed to adjust medication inventory", error);
  }
};

exports.deleteMedication = async (req, res) => {
  try {
    const { medicationId } = req.params;
    if (!isObjectId(medicationId)) {
      return sendError(res, 400, "Invalid medication ID");
    }

    const medication = await Medication.findById(medicationId);
    if (!medication) {
      return sendError(res, 404, "Medication not found");
    }

    const patient = await Patient.findOne({
      _id: medication.patient,
      caregivers: req.user._id
    });
    if (!patient) {
      return sendError(res, 404, "Medication not found");
    }

    const token = await reservePatientWrite(patient._id, req.user._id);
    if (!token) {
      return sendError(
        res,
        409,
        "This patient is being deleted and medication cannot be changed right now."
      );
    }

    const result = await runReservedWrite(patient._id, token, async () => {
      const currentMedication = await Medication.findOne({
        _id: medicationId,
        patient: patient._id,
        isArchived: { $ne: true }
      });
      if (!currentMedication) {
        const error = new Error("Medication not found");
        error.status = 404;
        throw error;
      }

      const hasDoseHistory = await DoseLog.exists({
        medication: currentMedication._id
      });
      if (hasDoseHistory) {
        const error = new Error(
          "This medication has dose history and cannot be deleted. You can mark it completed instead."
        );
        error.status = 409;
        throw error;
      }

      currentMedication.isArchived = true;
      currentMedication.status = "completed";
      await currentMedication.save();
      return currentMedication;
    });
    if ([404, 409].includes(result.operationError?.status) && !result.cleanupError) {
      return sendError(
        res,
        result.operationError.status,
        result.operationError.message
      );
    }

    const reservationError = sendReservedWriteError(
      res,
      "Failed to delete medication",
      result
    );
    if (reservationError) {
      return reservationError;
    }

    return res.status(200).json({
      success: true,
      message: "Medication archived successfully",
      medication: result.value
    });
  } catch (error) {
    return handleError(res, "Failed to delete medication", error);
  }
};
