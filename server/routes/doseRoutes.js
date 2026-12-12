
const express = require("express");
const router = express.Router();

const {
  recordDose,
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
  "/history/:patientId",
  protect,
  requireRole("caregiver"),
  getDoseHistory
);

module.exports = router;
