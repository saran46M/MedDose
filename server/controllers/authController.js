
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const { logServerError } = require("../utils/safeLogger");
const { isJsonObject } = require("../utils/requestValidation");

const isValidEmail = (value) =>
  typeof value === "string" &&
  value.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const invalidCredentialsMessage = "Unable to register with those details";

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "7d" }
  );
};

// Register user
exports.register = async (req, res) => {
  try {
    if (!isJsonObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details"
      });
    }

    const { name, email, password } = req.body;
    const normalizedName = typeof name === "string" ? name.trim() : "";

    if (
      normalizedName.length < 2 ||
      normalizedName.length > 60 ||
      !isValidEmail(email) ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid name, email and password"
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters and no more than 72 UTF-8 bytes"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: invalidCredentialsMessage
      });
    }

    const user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password,
      role: "caregiver"
    });

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: "Registration successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: invalidCredentialsMessage
      });
    }
    logServerError("Registration failed", error);
    res.status(500).json({
      success: false,
      message: "Registration failed"
    });
  }
};

// Login user
exports.login = async (req, res) => {
  try {
    if (!isJsonObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }
    const { email, password } = req.body;

    if (!isValidEmail(email) || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    }).select("+password");

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    logServerError("Login failed", error);
    res.status(500).json({
      success: false,
      message: "Login failed"
    });
  }
};

exports.getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role
    }
  });
};
