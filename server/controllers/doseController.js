
const mongoose = require("mongoose");
const DoseLog = require("../models/DoseLog");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");

exports.recordDose = async (req, res) => {
  try {
    const { medicationId, scheduledDate, timeSlot } = req.body;

    if (!medicationId || !scheduledDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: "Medication, date and time slot are required"
      });
    }

    if (!mongoose.isValidObjectId(medicationId)) {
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
      !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) ||
      !Number.isFinite(Date.parse(`${scheduledDate}T00:00:00Z`)) ||
      new Date(`${scheduledDate}T00:00:00Z`).toISOString().slice(0, 10) !== scheduledDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid scheduled date"
      });
    }

    const medication = await Medication.findOne({
      _id: medicationId,
      isActive: true
    });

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
      return res.status(403).json({
        success: false,
        message: "You cannot access this medication"
      });
    }

    if (!medication.schedule.includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message: "This time slot is not scheduled for the medication"
      });
    }

    if (medication.remainingStock < medication.unitsPerDose) {
      return res.status(400).json({
        success: false,
        message: "Insufficient medicine stock"
      });
    }

    // Atomically reserve stock so concurrent requests cannot
    // both decrement the same remaining quantity.
    const updatedMedication = await Medication.findOneAndUpdate(
      {
        _id: medicationId,
        remainingStock: { $gte: medication.unitsPerDose },
        isActive: true
      },
      {
        $inc: { remainingStock: -medication.unitsPerDose }
      },
      { new: true }
    );

    if (!updatedMedication) {
      return res.status(409).json({
        success: false,
        message: "Medicine stock is no longer available"
      });
    }

    try {
      const dose = await DoseLog.create({
        patient: patient._id,
        medication: medicationId,
        scheduledDate,
        timeSlot,
        status: "Taken",
        recordedBy: req.user._id
      });

      return res.status(201).json({
        success: true,
        message: "Dose recorded successfully",
        dose,
        remainingStock: updatedMedication.remainingStock,
        refillNeeded:
          updatedMedication.remainingStock <=
          updatedMedication.lowStockThreshold
      });
    } catch (error) {
      // Restore stock if dose record creation fails
      await Medication.updateOne(
        { _id: medicationId },
        { $inc: { remainingStock: medication.unitsPerDose } }
      );

      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "This dose has already been recorded"
        });
      }

      throw error;
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to record dose",
      error: error.message
    });
  }
};

exports.getDoseHistory = async (req, res) => {
  try {
    const { patientId } = req.params;

    if (!mongoose.isValidObjectId(patientId)) {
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

    const history = await DoseLog.find({
      patient: patientId
    })
      .populate("medication", "medicineName dosage")
      .populate("recordedBy", "name")
      .sort({ scheduledDate: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to retrieve dose history"
    });
  }
};
