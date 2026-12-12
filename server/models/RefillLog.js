const mongoose = require("mongoose");

const refillLogSchema = new mongoose.Schema(
  {
    medication: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medication",
      required: true
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true
    },
    previousStock: {
      type: Number,
      required: true,
      min: 0
    },
    quantityAdded: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Refill quantity must be a positive integer"
      }
    },
    newStock: {
      type: Number,
      required: true,
      min: 0
    },
    refillDate: {
      type: Date,
      default: Date.now
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    requestId: {
      type: String,
      required: true,
      trim: true,
      minlength: 8,
      maxlength: 128,
      unique: true
    },
    status: {
      type: String,
      enum: ["refilled"],
      default: "refilled"
    }
  },
  {
    timestamps: true
  }
);

refillLogSchema.index({ patient: 1, refillDate: -1 });
refillLogSchema.index({ medication: 1, refillDate: -1 });

module.exports = mongoose.model("RefillLog", refillLogSchema);
