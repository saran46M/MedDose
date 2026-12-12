const scheduledTimeOptions = ["Morning", "Afternoon", "Night"];

const normalizeFrequency = (frequency) => {
  if (frequency === undefined || frequency === null) {
    return "Daily";
  }

  if (typeof frequency === "string" && frequency.trim().toLowerCase() === "daily") {
    return "Daily";
  }

  return null;
};

const dateOnly = (value) => {
  if (!value) {
    return null;
  }

  return new Date(value).toISOString().slice(0, 10);
};

const getScheduledTimesForDate = (medication, scheduledDate) => {
  if (normalizeFrequency(medication.frequency) !== "Daily") {
    return null;
  }

  const startDate = dateOnly(medication.startDate);
  const endDate = dateOnly(medication.endDate);
  if (
    (startDate && scheduledDate < startDate) ||
    (endDate && scheduledDate > endDate)
  ) {
    return [];
  }

  const schedule = medication.schedule || medication.scheduledTimes;
  return Array.isArray(schedule)
    ? schedule.filter((time) => scheduledTimeOptions.includes(time))
    : [];
};

module.exports = {
  getScheduledTimesForDate,
  normalizeFrequency
};
