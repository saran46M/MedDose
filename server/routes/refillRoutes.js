
const express = require("express");
const router = express.Router();

const { getRefillAlerts } = require("../controllers/refillController");
const { protect, requireRole } = require("../middleware/authMiddleware");

router.get(
  "/",
  protect,
  requireRole("caregiver"),
  getRefillAlerts
);

module.exports = router;
