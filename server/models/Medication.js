
const mongoose = require("mongoose");

const medicationSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true
    },

    medicineName: {
      type: String,
      required: [true, "Medicine name is required"],
      trim: true,
      maxlength: 100
    },

    dosage: {
      type: String,
      required: [true, "Dosage is required"],
      trim: true
    },

    unitsPerDose: {
      type: Number,
      required: true,
      min: 0.1
    },

    schedule: {
      type: [String],
      enum: ["Morning", "Afternoon", "Night"],
      required: true,
      validate: {
        validator: function (value) {
          return value.length > 0 &&
            new Set(value).size === value.length;
        },
        message: "Select at least one unique schedule"
      }
    },

    totalStock: {
      type: Number,
      required: true,
      min: 0
    },

    remainingStock: {
      type: Number,
      required: true,
      min: 0
    },

    lowStockThreshold: {
      type: Number,
      default: 5,
      min: 0
    },

    isActive: {
      type: Boolean,
      default: true
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  {
    timestamps: true
  }
);

medicationSchema.index({ patient: 1, isActive: 1 });

module.exports = mongoose.model("Medication", medicationSchema);
