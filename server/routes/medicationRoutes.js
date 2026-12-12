
const express = require("express");
const router = express.Router();

const {
  createMedication,
  getMedications,
  getMedication,
  updateMedication,
  adjustMedicationInventory,
  deleteMedication
} = require("../controllers/medicationController");

const { protect, requireRole } = require("../middleware/authMiddleware");

router.post(
  "/",
  protect,
  requireRole("caregiver"),
  createMedication
);

router.get("/", protect, requireRole("caregiver"), getMedications);
router.get("/patient/:patientId", protect, requireRole("caregiver"), getMedications);
router.get("/:medicationId", protect, requireRole("caregiver"), getMedication);
router.put(
  "/:medicationId",
  protect,
  requireRole("caregiver"),
  updateMedication
);
router.patch(
  "/:medicationId/inventory",
  protect,
  requireRole("caregiver"),
  adjustMedicationInventory
);

router.delete(
  "/:medicationId",
  protect,
  requireRole("caregiver"),
  deleteMedication
);

module.exports = router;
