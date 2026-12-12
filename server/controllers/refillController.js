
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");

exports.getRefillAlerts = async (req, res) => {
  try {
    const patients = await Patient.find({
      caregivers: req.user._id
    }).select("_id");

    const patientIds = patients.map((patient) => patient._id);

    const alerts = await Medication.find({
      patient: { $in: patientIds },
      isActive: true,
      $expr: {
        $lte: ["$remainingStock", "$lowStockThreshold"]
      }
    })
      .populate("patient", "fullName")
      .sort({ remainingStock: 1 });

    res.status(200).json({
      success: true,
      count: alerts.length,
      alerts
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to retrieve refill alerts"
    });
  }
};
