
const express = require("express");
const router = express.Router();

const {
  getRefillAlerts,
  updateRefillStatus,
  recordRefill,
  getRefillHistory
} = require("../controllers/refillController");
const { protect, requireRole } = require("../middleware/authMiddleware");

router.get(
  "/history",
  protect,
  requireRole("caregiver"),
  getRefillHistory
);

router.post(
  "/",
  protect,
  requireRole("caregiver"),
  recordRefill
);

router.patch(
  "/:medicationId/status",
  protect,
  requireRole("caregiver"),
  updateRefillStatus
);

router.get(
  "/",
  protect,
  requireRole("caregiver"),
  getRefillAlerts
);

module.exports = router;
