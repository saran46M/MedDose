
const mongoose = require("mongoose");
const Medication = require("../models/Medication");
const Patient = require("../models/Patient");

// Add medication
exports.createMedication = async (req, res) => {
  try {
    const {
      patientId,
      medicineName,
      dosage,
      unitsPerDose,
      schedule,
      totalStock,
      lowStockThreshold
    } = req.body;

    if (
      !patientId ||
      !medicineName ||
      !dosage ||
      unitsPerDose == null ||
      !schedule ||
      totalStock == null
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required medication details"
      });
    }

    if (!mongoose.isValidObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID"
      });
    }

    if (
      !Array.isArray(schedule) ||
      schedule.length === 0 ||
      schedule.some(
        (slot) => !["Morning", "Afternoon", "Night"].includes(slot)
      ) ||
      new Set(schedule).size !== schedule.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid, unique medication schedules"
      });
    }

    const stock = Number(totalStock);
    const units = Number(unitsPerDose);
    const threshold =
      lowStockThreshold == null ? 5 : Number(lowStockThreshold);

    if (
      !Number.isFinite(stock) ||
      !Number.isFinite(units) ||
      !Number.isFinite(threshold) ||
      stock < 0 ||
      units <= 0 ||
      threshold < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid stock and dosage quantities"
      });
    }

    // Verify patient belongs to logged-in caregiver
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

    const medication = await Medication.create({
      patient: patient._id,
      medicineName,
      dosage,
      unitsPerDose: units,
      schedule,
      totalStock: stock,
      remainingStock: stock,
      lowStockThreshold: threshold,
      createdBy: req.user._id
    });

    res.status(201).json({
      success: true,
      message: "Medication added successfully",
      medication
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to add medication",
      error: error.message
    });
  }
};

// Get medications for a patient
exports.getMedications = async (req, res) => {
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

    const medications = await Medication.find({
      patient: patientId,
      isActive: true
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: medications.length,
      medications
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch medications",
      error: error.message
    });
  }
};

const updateMedication = async (req, res) => {
  try {
    const { medicationId } = req.params;

    if (!mongoose.isValidObjectId(medicationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid medication ID"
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
        message: "Access denied"
      });
    }

    const allowedFields = [
      "medicineName",
      "dosage",
      "schedule",
      "lowStockThreshold",
      "isActive"
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        medication[field] = req.body[field];
      }
    }

    await medication.save();

    res.status(200).json({
      success: true,
      message: "Medication updated successfully",
      medication
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: "Failed to update medication",
      error: error.message
    });
  }
};

const deleteMedication = async (req, res) => {
  try {
    const { medicationId } = req.params;

    if (!mongoose.isValidObjectId(medicationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid medication ID"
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
        message: "Access denied"
      });
    }

    // Soft delete: retain medication history
    medication.isActive = false;
    await medication.save();

    res.status(200).json({
      success: true,
      message: "Medication deactivated successfully"
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete medication"
    });
  }
};

exports.updateMedication = updateMedication;
exports.deleteMedication = deleteMedication;
