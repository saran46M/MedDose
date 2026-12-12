
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");
const DoseLog = require("../models/DoseLog");

exports.getAdherence = async (req, res) => {
  try {
    const { patientId } = req.params;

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
      isActive: true
    });

    const today = new Date();
    const dates = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      dates.push(date.toISOString().slice(0, 10));
    }

    const logs = await DoseLog.find({
      patient: patientId,
      scheduledDate: { $in: dates }
    });

    const dailyReport = dates.map((date) => {
      let scheduled = 0;
      let taken = 0;

      medications.forEach((medication) => {
        scheduled += medication.schedule.length;

        medication.schedule.forEach((slot) => {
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
      dailyReport
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to calculate adherence"
    });
  }
};
