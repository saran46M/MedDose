
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const DoseLog = require("../models/DoseLog");
const RefillLog = require("../models/RefillLog");
const { logServerError } = require("../utils/safeLogger");
const {
  calculateAnalyticsReport,
  getRefillQueryBounds,
  parseAnalyticsDateRange
} = require("../utils/analyticsCalculator");
const { getScheduledTimesForDate } = require("../utils/medicationSchedule");
const { getLowStockMedicationFilter } = require("../utils/refillQuery");
const { isObjectId } = require("../utils/requestValidation");

exports.getAnalyticsReport = async (req, res) => {
  try {
    const { startDate, endDate, patientId } = req.query;
    const timeZone = req.query.timeZone || "UTC";
    const range = parseAnalyticsDateRange(
      startDate,
      endDate,
      timeZone
    );
    if (range.error) {
      return res.status(400).json({
        success: false,
        message: range.error
      });
    }

    if (patientId && !isObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID"
      });
    }

    const patientFilter = { caregivers: req.user._id };
    if (patientId) {
      patientFilter._id = patientId;
    }
    const patients = await Patient.find(patientFilter)
      .select("_id fullName")
      .lean();

    if (patientId && patients.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Patient not found or access denied"
      });
    }

    const patientIds = patients.map((patient) => patient._id);
    let medications = [];
    let doseLogs = [];
    let refillLogs = [];
    let lowStockCount = 0;

    if (patientIds.length > 0) {
      const [medicationResults, doseResults, refillResults, stockCount] =
        await Promise.all([
          Medication.find({
            patient: { $in: patientIds },
            isActive: true,
            isArchived: { $ne: true },
            status: { $in: ["active", null] }
          }).lean(),
          DoseLog.find({
            patient: { $in: patientIds },
            scheduledDate: {
              $gte: range.startDate,
              $lte: range.endDate
            }
          })
            .select("medication scheduledDate timeSlot status")
            .lean(),
          RefillLog.find({
            patient: { $in: patientIds },
            refillDate: getRefillQueryBounds(range.startDate, range.endDate)
          })
            .select("refillDate quantityAdded")
            .lean(),
          Medication.countDocuments(
            getLowStockMedicationFilter(patientIds)
          )
        ]);
      medications = medicationResults;
      doseLogs = doseResults;
      refillLogs = refillResults;
      lowStockCount = stockCount;
    }

    const report = calculateAnalyticsReport({
      patients,
      medications,
      doseLogs,
      refillLogs,
      startDate: range.startDate,
      endDate: range.endDate,
      today: range.today,
      timeZone: range.timeZone,
      lowStockCount
    });

    return res.status(200).json({ success: true, ...report });
  } catch (error) {
    logServerError("Failed to generate analytics report", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate analytics report"
    });
  }
};

exports.getAdherence = async (req, res) => {
  try {
    const { patientId } = req.params;
    if (!isObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID"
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

    const medications = await Medication.find({
      patient: patientId,
      isActive: true,
      isArchived: { $ne: true },
      status: { $in: ["active", null] }
    });

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const dates = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - i);
      dates.push(date.toISOString().slice(0, 10));
    }

    const logs = await DoseLog.find({
      patient: patientId,
      scheduledDate: { $in: dates }
    });

    const unsupportedFrequencies = new Set();
    const dailyReport = dates.map((date) => {
      let scheduled = 0;
      let taken = 0;

      medications.forEach((medication) => {
        const scheduledTimes = getScheduledTimesForDate(medication, date);
        if (scheduledTimes === null) {
          unsupportedFrequencies.add(
            medication.frequency || "unknown"
          );
          return;
        }
        scheduled += scheduledTimes.length;

        scheduledTimes.forEach((slot) => {
          const log = logs.find(
            (item) =>
              item.medication.toString() === medication._id.toString() &&
              item.scheduledDate === date &&
              item.timeSlot === slot
          );

          if (log && log.status === "Taken") {
            taken++;
          }
        });
      });

      return {
        date,
        scheduled,
        taken,
        adherence: scheduled
          ? Math.round((taken / scheduled) * 100)
          : 0
      };
    });

    const totalScheduled = dailyReport.reduce(
      (sum, day) => sum + day.scheduled,
      0
    );

    const totalTaken = dailyReport.reduce(
      (sum, day) => sum + day.taken,
      0
    );

    res.status(200).json({
      success: true,
      overallAdherence: totalScheduled
        ? Math.round((totalTaken / totalScheduled) * 100)
        : 0,
      dailyReport,
      ...(unsupportedFrequencies.size > 0
        ? {
            warnings: [
              `Adherence excludes unsupported medication frequencies: ${[
                ...unsupportedFrequencies
              ].join(", ")}`
            ]
          }
        : {})
    });
  } catch (error) {
    logServerError("Failed to calculate adherence", error);
    res.status(500).json({
      success: false,
      message: "Failed to calculate adherence"
    });
  }
};
