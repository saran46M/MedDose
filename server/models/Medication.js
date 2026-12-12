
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
      minlength: 2,
      maxlength: 100
    },

    category: {
      type: String,
      enum: [
        "Tablet",
        "Capsule",
        "Syrup",
        "Liquid",
        "Injection",
        "Topical",
        "Inhaler",
        "Other"
      ],
      default: "Other"
    },

    dosage: {
      type: String,
      trim: true
    },

    dosageAmount: {
      type: Number,
      min: 0.01
    },

    dosageUnit: {
      type: String,
      trim: true,
      maxlength: 30
    },

    frequency: {
      type: String,
      trim: true,
      maxlength: 50,
      default: "Daily"
    },

    unitsPerDose: {
      type: Number,
      default: 1,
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

    startDate: {
      type: Date,
      default: null
    },

    endDate: {
      type: Date,
      default: null
    },

    totalStock: {
      type: Number,
      default: 0,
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

    refillStatus: {
      type: String,
      enum: ["low-stock", "refill-needed", "refill-ordered", "refilled"]
    },

    instructions: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    status: {
      type: String,
      enum: ["active", "paused", "completed"]
    },

    isArchived: {
      type: Boolean,
      default: false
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

medicationSchema.virtual("name")
  .get(function () {
    return this.medicineName;
  })
  .set(function (value) {
    this.medicineName = value;
  });

medicationSchema.virtual("scheduledTimes")
  .get(function () {
    return this.schedule;
  })
  .set(function (value) {
    this.schedule = value;
  });

medicationSchema.virtual("inventoryQuantity")
  .get(function () {
    return this.remainingStock;
  })
  .set(function (value) {
    this.remainingStock = value;
  });

medicationSchema.virtual("refillThreshold")
  .get(function () {
    return this.lowStockThreshold;
  })
  .set(function (value) {
    this.lowStockThreshold = value;
  });

medicationSchema.pre("validate", function () {
  if (!this.status) {
    this.status = this.isActive === false ? "completed" : "active";
  }
  this.isActive = this.status === "active";

  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate("endDate", "End date must be on or after the start date");
  }
});

medicationSchema.set("toJSON", { virtuals: true });
medicationSchema.set("toObject", { virtuals: true });

medicationSchema.index({ patient: 1, isActive: 1 });
medicationSchema.index({ patient: 1, isArchived: 1, createdAt: -1 });

module.exports = mongoose.model("Medication", medicationSchema);
