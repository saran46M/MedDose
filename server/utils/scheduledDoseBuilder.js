const { getScheduledTimesForDate } = require("./medicationSchedule");

const buildScheduledDoses = (
  medications,
  logs,
  dates,
  fallbackPatientId = null
) => {
  const logsBySlot = new Map(
    logs.map((log) => [
      `${log.medication.toString()}|${log.scheduledDate}|${log.timeSlot}`,
      log
    ])
  );
  const unsupportedFrequencies = new Set();
  const doses = [];

  dates.forEach((scheduledDate) => {
    medications.forEach((medication) => {
      const scheduledTimes = getScheduledTimesForDate(
        medication,
        scheduledDate
      );
      if (scheduledTimes === null) {
        unsupportedFrequencies.add(medication.frequency || "unknown");
        return;
      }

      scheduledTimes.forEach((timeSlot) => {
        const medicationId = medication._id.toString();
        const log = logsBySlot.get(
          `${medicationId}|${scheduledDate}|${timeSlot}`
        );
        doses.push({
          patientId: (medication.patient || fallbackPatientId).toString(),
          medication: {
            _id: medication._id,
            medicineName: medication.medicineName,
            dosage: medication.dosage,
            dosageAmount: medication.dosageAmount,
            dosageUnit: medication.dosageUnit
          },
          scheduledDate,
          timeSlot,
          status: log?.status || "Pending",
          recordedAt: log?.recordedAt || null
        });
      });
    });
  });

  return {
    doses,
    unsupportedFrequencies: [...unsupportedFrequencies]
  };
};

module.exports = { buildScheduledDoses };
