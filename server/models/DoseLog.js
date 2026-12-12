
const mongoose = require("mongoose");

const doseLogSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true
    },

    medication: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medication",
      required: true
    },

    scheduledDate: {
      type: String,
      required: true
    },

    timeSlot: {
      type: String,
      enum: ["Morning", "Afternoon", "Night"],
      required: true
    },

    status: {
      type: String,
      enum: ["Taken", "Missed", "Skipped"],
      default: "Taken"
    },

    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    recordedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

// One dose record per medication, date and time slot
doseLogSchema.index(
  {
    medication: 1,
    scheduledDate: 1,
    timeSlot: 1
  },
  {
    unique: true
  }
);

module.exports = mongoose.model("DoseLog", doseLogSchema);
