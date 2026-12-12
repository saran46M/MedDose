const { getScheduledTimesForDate } = require("./medicationSchedule");

const DAY_MS = 86400000;
const MAX_REPORT_DAYS = 366;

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

const formatDateInTimeZone = (date, timeZone) => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => ["year", "month", "day"].includes(part.type))
      .map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
};

const parseAnalyticsDateRange = (
  startDate,
  endDate,
  timeZone = "UTC",
  now = new Date()
) => {
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    return { error: "Provide a valid reporting time zone" };
  }

  const normalizedTimeZone = timeZone.trim();
  let today;
  try {
    today = formatDateInTimeZone(now, normalizedTimeZone);
  } catch {
    return { error: "Provide a valid IANA reporting time zone" };
  }

  if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
    return { error: "Provide valid startDate and endDate values (YYYY-MM-DD)" };
  }
  if (startDate > endDate) {
    return { error: "The reporting start date must be on or before the end date" };
  }
  if (endDate > today) {
    return { error: "Future dates cannot be included in analytics" };
  }

  const dayCount =
    (Date.parse(`${endDate}T00:00:00.000Z`) -
      Date.parse(`${startDate}T00:00:00.000Z`)) /
      DAY_MS +
    1;
  if (dayCount > MAX_REPORT_DAYS) {
    return { error: "Analytics date ranges cannot exceed 366 days" };
  }

  return {
    startDate,
    endDate,
    today,
    timeZone: normalizedTimeZone
  };
};

const getDateRange = (startDate, endDate) => {
  const dates = [];
  for (
    let date = new Date(`${startDate}T00:00:00.000Z`);
    date <= new Date(`${endDate}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
};

const getRefillQueryBounds = (startDate, endDate) => ({
  $gte: new Date(
    Date.parse(`${startDate}T00:00:00.000Z`) - DAY_MS
  ),
  $lt: new Date(
    Date.parse(`${endDate}T00:00:00.000Z`) + DAY_MS * 2
  )
});

const isCurrentlyActiveMedication = (medication) =>
  !medication.isArchived &&
  ((medication.status === "active" && medication.isActive !== false) ||
    (!medication.status && medication.isActive === true));

const percentage = (taken, scheduled) =>
  scheduled ? Math.round((taken / scheduled) * 100) : null;

const calculateAnalyticsReport = ({
  patients,
  medications,
  doseLogs,
  refillLogs,
  startDate,
  endDate,
  today,
  timeZone,
  lowStockCount
}) => {
  const eligibleMedications = medications.filter(isCurrentlyActiveMedication);
  const patientById = new Map(
    patients.map((patient) => [patient._id.toString(), patient])
  );
  const daily = getDateRange(startDate, endDate).map((date) => ({
    date,
    scheduled: 0,
    taken: 0,
    missed: 0,
    pending: 0
  }));
  const dailyByDate = new Map(daily.map((day) => [day.date, day]));
  const doseBySlot = new Map();
  const duplicateDoseSlots = new Set();
  const warnings = new Set();

  doseLogs.forEach((log) => {
    const medicationId = (log.medication?._id || log.medication).toString();
    const key = `${medicationId}|${log.scheduledDate}|${log.timeSlot}`;
    const existing = doseBySlot.get(key);
    if (existing) {
      duplicateDoseSlots.add(key);
      if (log.status === "Taken") {
        doseBySlot.set(key, log);
      }
    } else {
      doseBySlot.set(key, log);
    }
  });

  const medicationTotals = new Map(
    eligibleMedications.map((medication) => [
      medication._id.toString(),
      {
        medicationId: medication._id,
        medicationName: medication.medicineName,
        patientId: medication.patient.toString(),
        scheduled: 0,
        taken: 0,
        missed: 0,
        pending: 0
      }
    ])
  );
  const patientTotals = new Map(
    patients.map((patient) => [
      patient._id.toString(),
      {
        patientId: patient._id,
        patientName: patient.fullName,
        activeMedicationCount: 0,
        scheduled: 0,
        taken: 0,
        missed: 0,
        pending: 0
      }
    ])
  );

  eligibleMedications.forEach((medication) => {
    const patientTotal = patientTotals.get(medication.patient.toString());
    if (patientTotal) {
      patientTotal.activeMedicationCount += 1;
    }
  });

  daily.forEach((day) => {
    eligibleMedications.forEach((medication) => {
      const scheduledTimes = getScheduledTimesForDate(medication, day.date);
      if (scheduledTimes === null) {
        warnings.add(
          `Unsupported frequency "${medication.frequency || "unknown"}" was excluded for ${medication.medicineName}.`
        );
        return;
      }

      scheduledTimes.forEach((timeSlot) => {
        day.scheduled += 1;
        const key = `${medication._id.toString()}|${day.date}|${timeSlot}`;
        const log = doseBySlot.get(key);
        const wasTaken = log?.status === "Taken";
        const wasExplicitlyMissed =
          log?.status === "Missed" || log?.status === "Skipped";
        const isMissed =
          wasExplicitlyMissed || (day.date < today && !wasTaken);
        const status = wasTaken ? "taken" : isMissed ? "missed" : "pending";
        day[status] += 1;

        const medicationTotal = medicationTotals.get(
          medication._id.toString()
        );
        if (medicationTotal) {
          medicationTotal.scheduled += 1;
          medicationTotal[status] += 1;
        }

        const patientTotal = patientTotals.get(medication.patient.toString());
        if (patientTotal) {
          patientTotal.scheduled += 1;
          patientTotal[status] += 1;
        }
      });
    });
  });

  if (duplicateDoseSlots.size > 0) {
    warnings.add(
      "Duplicate dose-log slots were found; each scheduled slot is counted once."
    );
  }

  const totals = daily.reduce(
    (result, day) => ({
      scheduled: result.scheduled + day.scheduled,
      taken: result.taken + day.taken,
      missed: result.missed + day.missed,
      pending: result.pending + day.pending
    }),
    { scheduled: 0, taken: 0, missed: 0, pending: 0 }
  );

  const medicationsReport = [...medicationTotals.values()]
    .map((item) => ({
      ...item,
      patientName:
        patientById.get(item.patientId)?.fullName || "Patient",
      adherencePercentage: percentage(item.taken, item.scheduled)
    }))
    .sort((a, b) => {
      const aRate = a.adherencePercentage ?? 101;
      const bRate = b.adherencePercentage ?? 101;
      return aRate - bRate || a.medicationName.localeCompare(b.medicationName);
    });

  const patientsReport = [...patientTotals.values()]
    .map((item) => ({
      ...item,
      adherencePercentage: percentage(item.taken, item.scheduled)
    }))
    .sort((a, b) => {
      const aRate = a.adherencePercentage ?? 101;
      const bRate = b.adherencePercentage ?? 101;
      return aRate - bRate || a.patientName.localeCompare(b.patientName);
    });

  const weeklyDays = daily.slice(-7);
  const weeklyTotals = weeklyDays.reduce(
    (result, day) => ({
      scheduled: result.scheduled + day.scheduled,
      taken: result.taken + day.taken,
      missed: result.missed + day.missed
    }),
    { scheduled: 0, taken: 0, missed: 0 }
  );

  const refillActivityByDate = new Map(
    daily.map((day) => [
      day.date,
      { date: day.date, records: 0, unitsAdded: 0 }
    ])
  );
  let totalRefillUnitsAdded = 0;
  let totalRefillRecords = 0;
  refillLogs.forEach((refill) => {
    const refillDate = formatDateInTimeZone(refill.refillDate, timeZone);
    const activity = refillActivityByDate.get(refillDate);
    if (!activity) {
      return;
    }
    activity.records += 1;
    activity.unitsAdded += refill.quantityAdded;
    totalRefillRecords += 1;
    totalRefillUnitsAdded += refill.quantityAdded;
  });

  return {
    dateRange: { startDate, endDate, timeZone },
    overview: {
      totalPatients: patients.length,
      activeMedicationCount: eligibleMedications.length,
      totalScheduledDoses: totals.scheduled,
      totalTakenDoses: totals.taken,
      totalMissedDoses: totals.missed,
      totalPendingDoses: totals.pending,
      overallAdherencePercentage: percentage(totals.taken, totals.scheduled)
    },
    daily,
    weekly: {
      days: weeklyDays,
      summary: {
        ...weeklyTotals,
        adherencePercentage: percentage(
          weeklyTotals.taken,
          weeklyTotals.scheduled
        )
      }
    },
    medications: medicationsReport,
    patients: patientsReport,
    refills: {
      totalRefillRecords,
      totalUnitsAdded: totalRefillUnitsAdded,
      currentLowStockMedicationCount: lowStockCount,
      activity: [...refillActivityByDate.values()]
    },
    warnings: [...warnings],
    limitations: [
      "Only medications currently active are included because medication status history is not stored.",
      "Missed doses are derived for dates before today when no Taken log exists; explicitly Missed or Skipped logs count as missed. These calculations do not create DoseLog records."
    ]
  };
};

module.exports = {
  calculateAnalyticsReport,
  formatDateInTimeZone,
  getDateRange,
  getRefillQueryBounds,
  isValidDateString,
  parseAnalyticsDateRange
};
