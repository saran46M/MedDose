
const express = require("express");
const router = express.Router();

const {
  createMedication,
  getMedications,
  updateMedication,
  deleteMedication,
} = require("../controllers/medicationController");

const { protect, requireRole } = require("../middleware/authMiddleware");


router.post(
  "/",
  protect,
  requireRole("caregiver"),
  createMedication
);

router.get(
  "/patient/:patientId",
  protect,
  requireRole("caregiver"),
  getMedications
);
router.put(
  "/:medicationId",
  protect,
  requireRole("caregiver"),
  updateMedication
);

router.delete(
  "/:medicationId",
  protect,
  requireRole("caregiver"),
  deleteMedication
);

module.exports = router;
