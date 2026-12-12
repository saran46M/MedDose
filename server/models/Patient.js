
const mongoose = require("mongoose");

const patientSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Patient name is required"],
      trim: true,
      minlength: 2,
      maxlength: 80
    },

    dateOfBirth: {
      type: Date,
      default: null
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    caregivers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],

    pendingWriteTokens: {
      type: [String],
      default: []
    },

    deletionLock: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

patientSchema.index({ caregivers: 1 });

module.exports = mongoose.model("Patient", patientSchema);
