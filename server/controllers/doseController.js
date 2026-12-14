
const mongoose = require("mongoose");
const DoseLog = require("../models/DoseLog");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const { logServerError } = require("../utils/safeLogger");
const {
  releasePatientWrite,
  reservePatientWrite
} = require("../utils/patientWriteGuard");
const { getScheduledTimesForDate } = require("../utils/medicationSchedule");
const { parseAnalyticsDateRange } = require("../utils/analyticsCalculator");
const { buildScheduledDoses } = require("../utils/scheduledDoseBuilder");
const { isJsonObject, isObjectId } = require("../utils/requestValidation");

const isValidDateString = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

const isValidDateRange = (startDate, endDate, requireBoth = false) => {
  if (
    (requireBoth && (!startDate || !endDate)) ||
    (startDate !== undefined && !isValidDateString(startDate)) ||
    (endDate !== undefined && !isValidDateString(endDate)) ||
    (startDate && endDate && startDate > endDate)
  ) {
    return false;
  }

  if (startDate && endDate) {
    const start = Date.parse(`${startDate}T00:00:00.000Z`);
    const end = Date.parse(`${endDate}T00:00:00.000Z`);
    if ((end - start) / 86400000 > 30) {
      return false;
    }
  }

  return true;
};

exports.recordDose = async (req, res) => {
  try {
    if (!isJsonObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Request body must be an object"
      });
    }
    const { medicationId, scheduledDate, timeSlot } = req.body;

    if (!medicationId || !scheduledDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: "Medication, date and time slot are required"
      });
    }

    if (!isObjectId(medicationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid medication ID"
      });
    }

    if (!["Morning", "Afternoon", "Night"].includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message: "Invalid time slot"
      });
    }

    if (
      !isValidDateString(scheduledDate)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid scheduled date"
      });
    }
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (scheduledDate > todayUtc) {
      return res.status(400).json({
        success: false,
        message: "Future dates cannot be recorded as taken doses"
      });
    }

    const medication = await Medication.findById(medicationId);

    if (!medication) {
      return res.status(404).json({
        success: false,
        message: "Medication not found"
      });
    }

    const patient = await Patient.findOne({
      _id: medication.patient,
      caregivers: req.user._id
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Medication not found"
      });
    }

    if (
      medication.isArchived ||
      medication.isActive !== true ||
      (medication.status && medication.status !== "active")
    ) {
      return res.status(409).json({
        success: false,
        message: "Dose recording is unavailable for inactive medication"
      });
    }

    const scheduledTimes = getScheduledTimesForDate(
      medication,
      scheduledDate
    );
    if (scheduledTimes === null) {
      return res.status(409).json({
        success: false,
        message: "This medication frequency is not currently supported"
      });
    }

    if (!scheduledTimes.includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message:
          "This date or time slot is not scheduled for the medication"
      });
    }

    const alreadyRecorded = await DoseLog.exists({
      medication: medicationId,
      scheduledDate,
      timeSlot
    });
    if (alreadyRecorded) {
      return res.status(409).json({
        success: false,
        message: "This dose has already been recorded"
      });
    }

    if (medication.remainingStock < medication.unitsPerDose) {
      return res.status(400).json({
        success: false,
        message: "Insufficient medicine stock"
      });
    }

    const writeToken = await reservePatientWrite(patient._id, req.user._id);
    if (!writeToken) {
      return res.status(409).json({
        success: false,
        message: "This patient is being deleted and cannot receive dose history."
      });
    }

    let responseStatus;
    let responseBody;
    let operationError;
    let session;
    try {
      try {
        session = await mongoose.startSession();
        await session.withTransaction(async () => {
          const scheduledDayStart = new Date(`${scheduledDate}T00:00:00.000Z`);
          const scheduledDayEnd = new Date(`${scheduledDate}T23:59:59.999Z`);
          const updatedMedication = await Medication.findOneAndUpdate(
            {
              _id: medicationId,
              patient: patient._id,
              remainingStock: { $gte: medication.unitsPerDose },
              isActive: true,
              isArchived: { $ne: true },
              status: { $in: ["active", null] },
              schedule: timeSlot,
              $and: [
                {
                  $or: [
                    { frequency: { $regex: /^daily$/i } },
                    { frequency: { $exists: false } },
                    { frequency: null }
                  ]
                },
                {
                  $or: [
                    { startDate: { $exists: false } },
                    { startDate: null },
                    { startDate: { $lte: scheduledDayEnd } }
                  ]
                },
                {
                  $or: [
                    { endDate: { $exists: false } },
                    { endDate: null },
                    { endDate: { $gte: scheduledDayStart } }
                  ]
                }
              ]
            },
            {
              $inc: { remainingStock: -medication.unitsPerDose }
            },
            { new: true, session }
          );

          if (!updatedMedication) {
            const error = new Error(
              "Medication stock or schedule changed; refresh the medication and try again"
            );
            error.status = 409;
            throw error;
          }

          const dose = new DoseLog({
            patient: patient._id,
            medication: medicationId,
            scheduledDate,
            timeSlot,
            status: "Taken",
            recordedBy: req.user._id
          });
          await dose.save({ session });

          responseStatus = 201;
          responseBody = {
            success: true,
            message: "Dose recorded successfully",
            dose,
            remainingStock: updatedMedication.remainingStock,
            refillNeeded:
              updatedMedication.remainingStock <=
              updatedMedication.lowStockThreshold
          };
        });
      } catch (error) {
        operationError = error;
        if (error.code === 11000 || error.status === 409) {
          responseStatus = 409;
          responseBody = {
            success: false,
            message:
              error.code === 11000
                ? "This dose has already been recorded"
                : error.message
          };
        }
      } finally {
        if (session) {
          try {
            await session.endSession();
          } catch (cleanupError) {
            logServerError("Failed to end dose transaction session", cleanupError);
          }
        }
      }
    } finally {
      try {
        await releasePatientWrite(patient._id, writeToken);
      } catch (cleanupError) {
        logServerError("Failed to release patient dose reservation", cleanupError);
      }
    }

    if (operationError && responseStatus !== 409) {
      throw operationError;
    }
    if (responseStatus === undefined) {
      throw new Error("Dose transaction completed without a result");
    }

    return res.status(responseStatus).json(responseBody);
  } catch (error) {
    logServerError("Failed to record dose", error);
    res.status(500).json({
      success: false,
      message: "Failed to record dose"
    });
  }
};

exports.getScheduledDoses = async (req, res) => {
  try {
    const { patientId } = req.params;
    const { startDate, endDate } = req.query;

    if (!isObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID"
      });
    }

    if (!isValidDateRange(startDate, endDate, true)) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid date range of no more than 31 days"
      });
    }

    const patient = await Patient.findOne({
      _id: patientId,
      caregivers: req.user._id
    }).select("_id");

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found or access denied"
      });
    }

    const [medications, logs] = await Promise.all([
      Medication.find({
        patient: patientId,
        isActive: true,
        isArchived: { $ne: true },
        status: { $in: ["active", null] }
      })
        .select(
          "medicineName dosage dosageAmount dosageUnit schedule frequency startDate endDate"
        )
        .sort({ medicineName: 1 }),
      DoseLog.find({
        patient: patientId,
        scheduledDate: { $gte: startDate, $lte: endDate }
      }).select("medication scheduledDate timeSlot status recordedAt")
    ]);

    const dates = [];
    for (
      let date = new Date(`${startDate}T00:00:00.000Z`);
      date <= new Date(`${endDate}T00:00:00.000Z`);
      date.setUTCDate(date.getUTCDate() + 1)
    ) {
      dates.push(date.toISOString().slice(0, 10));
    }

    const schedule = buildScheduledDoses(
      medications,
      logs,
      dates,
      patientId
    );
    const doses = schedule.doses.map((dose) => {
      const responseDose = { ...dose };
      delete responseDose.patientId;
      return responseDose;
    });

    return res.status(200).json({
      success: true,
      count: doses.length,
      doses,
      ...(schedule.unsupportedFrequencies.length > 0
        ? {
            warnings: [
              `Unsupported medication frequencies were excluded: ${schedule.unsupportedFrequencies.join(", ")}`
            ]
          }
        : {})
    });
  } catch (error) {
    logServerError("Failed to retrieve scheduled doses", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve scheduled doses"
    });
  }
};

exports.getCaregiverTodaySchedule = async (req, res) => {
  try {
    const { date } = req.query;
    const timeZone = req.query.timeZone || "UTC";
    const range = parseAnalyticsDateRange(date, date, timeZone);
    if (range.error || range.today !== date) {
      return res.status(400).json({
        success: false,
        message: range.error || "The requested schedule date must be today"
      });
    }

    const patients = await Patient.find({
      caregivers: req.user._id
    })
      .select("_id fullName")
      .lean();
    const patientIds = patients.map((patient) => patient._id);
    if (patientIds.length === 0) {
      return res.status(200).json({
        success: true,
        date,
        count: 0,
        doses: []
      });
    }

    const [medications, logs] = await Promise.all([
      Medication.find({
        patient: { $in: patientIds },
        isActive: true,
        isArchived: { $ne: true },
        status: { $in: ["active", null] }
      })
        .select(
          "patient medicineName dosage dosageAmount dosageUnit schedule frequency startDate endDate"
        )
        .sort({ medicineName: 1 })
        .lean(),
      DoseLog.find({
        patient: { $in: patientIds },
        scheduledDate: date
      }).select("medication scheduledDate timeSlot status recordedAt").lean()
    ]);

    const schedule = buildScheduledDoses(medications, logs, [date]);
    const patientById = new Map(
      patients.map((patient) => [patient._id.toString(), patient])
    );
    const doses = schedule.doses.map(
      ({ patientId, ...dose }) => ({
        ...dose,
        patient: patientById.get(patientId)
      })
    );

    return res.status(200).json({
      success: true,
      date,
      count: doses.length,
      doses,
      ...(schedule.unsupportedFrequencies.length > 0
        ? {
            warnings: [
              `Unsupported medication frequencies were excluded: ${schedule.unsupportedFrequencies.join(", ")}`
            ]
          }
        : {})
    });
  } catch (error) {
    logServerError("Failed to retrieve caregiver schedule", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve today's medication schedule"
    });
  }
};

exports.getDoseHistory = async (req, res) => {
  try {
    const { patientId } = req.params;
    const { startDate, endDate } = req.query;

    if (!isObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID"
      });
    }

    if (!isValidDateRange(startDate, endDate)) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid date range of no more than 31 days"
      });
    }

    const patient = await Patient.findOne({
      _id: patientId,
      caregivers: req.user._id
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found or access denied"
      });
    }

    const historyFilter = { patient: patientId };
    if (startDate || endDate) {
      historyFilter.scheduledDate = {};
      if (startDate) {
        historyFilter.scheduledDate.$gte = startDate;
      }
      if (endDate) {
        historyFilter.scheduledDate.$lte = endDate;
      }
    }

    const history = await DoseLog.find(historyFilter)
      .populate("medication", "medicineName dosage dosageAmount dosageUnit")
      .populate("recordedBy", "name")
      .sort({ scheduledDate: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    logServerError("Failed to retrieve dose history", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve dose history"
    });
  }
};
