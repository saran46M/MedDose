
const express = require("express");
const router = express.Router();

const { getAdherence } = require("../controllers/analyticsController");
const { protect, requireRole } = require("../middleware/authMiddleware");

router.get(
  "/adherence/:patientId",
  protect,
  requireRole("caregiver"),
  getAdherence
);

module.exports = router;
