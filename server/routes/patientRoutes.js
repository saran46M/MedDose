
const express = require("express");

const router = express.Router();

const {
  createPatient,
  getPatients,
  getPatient,
  updatePatient,
  deletePatient
} = require("../controllers/patientController");

const { protect, requireRole } = require("../middleware/authMiddleware");

// Only authenticated caregivers can manage patient profiles
router.post("/", protect, requireRole("caregiver"), createPatient);

router.get("/", protect, requireRole("caregiver"), getPatients);

router.get("/:patientId", protect, requireRole("caregiver"), getPatient);
router.put("/:patientId", protect, requireRole("caregiver"), updatePatient);
router.delete("/:patientId", protect, requireRole("caregiver"), deletePatient);

module.exports = router;
