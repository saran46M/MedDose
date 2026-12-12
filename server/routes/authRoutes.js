
const express = require("express");
const { rateLimit } = require("express-rate-limit");

const router = express.Router();
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler(_req, res) {
    return res.status(429).json({
      success: false,
      message: "Too many authentication attempts. Try again later."
    });
  }
});

const {
  register,
  login,
  getMe
} = require("../controllers/authController");

const { protect } = require("../middleware/authMiddleware");

// Public routes
router.post("/register", authRateLimit, register);
router.post("/login", authRateLimit, login);

// Protected route
router.get("/me", protect, getMe);

module.exports = router;
