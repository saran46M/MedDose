const getLowStockMedicationFilter = (patientIds) => ({
  patient: { $in: patientIds },
  isArchived: { $ne: true },
  $or: [
    { status: { $in: ["active", "paused"] } },
    { isActive: true, status: { $in: [null] } }
  ],
  $expr: {
    $lte: ["$remainingStock", "$lowStockThreshold"]
  }
});

module.exports = { getLowStockMedicationFilter };
