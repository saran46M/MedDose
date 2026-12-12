
const express = require("express");
const router = express.Router();

const {
  getAdherence,
  getAnalyticsReport
} = require("../controllers/analyticsController");
const { protect, requireRole } = require("../middleware/authMiddleware");

router.get(
  "/report",
  protect,
  requireRole("caregiver"),
  getAnalyticsReport
);
router.get(
  "/adherence/:patientId",
  protect,
  requireRole("caregiver"),
  getAdherence
);

module.exports = router;
