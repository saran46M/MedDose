
const express = require("express");
const router = express.Router();

const {
  recordDose,
  getCaregiverTodaySchedule,
  getScheduledDoses,
  getDoseHistory
} = require("../controllers/doseController");

const {
  protect,
  requireRole
} = require("../middleware/authMiddleware");

router.post(
  "/record",
  protect,
  requireRole("caregiver"),
  recordDose
);

router.get(
  "/today-schedule",
  protect,
  requireRole("caregiver"),
  getCaregiverTodaySchedule
);

router.get(
  "/schedule/:patientId",
  protect,
  requireRole("caregiver"),
  getScheduledDoses
);

router.get(
  "/history/:patientId",
  protect,
  requireRole("caregiver"),
  getDoseHistory
);

module.exports = router;
