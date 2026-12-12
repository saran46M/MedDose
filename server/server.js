
const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const helmet = require("helmet");

dotenv.config();

const { validateSecurityConfig } = require("./config/security");
const { logServerError } = require("./utils/safeLogger");
const connectDB = require("./config/db");
const securityConfig = validateSecurityConfig();
const authRoutes = require("./routes/authRoutes");
const patientRoutes = require("./routes/patientRoutes");
const medicationRoutes = require("./routes/medicationRoutes");
const doseRoutes = require("./routes/doseRoutes");
const refillRoutes = require("./routes/refillRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");

const app = express();

app.use(
  securityConfig.production
    ? helmet()
    : helmet({ strictTransportSecurity: false })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || securityConfig.allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      const error = new Error("Origin is not allowed");
      error.status = 403;
      return callback(error);
    },
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
    maxAge: 600
  })
);
app.use(express.json({ limit: "32kb" }));
app.use("/api/auth", authRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/medications", medicationRoutes);
app.use("/api/doses", doseRoutes);
app.use("/api/refills", refillRoutes);
app.use("/api/analytics", analyticsRoutes);

// Health check API
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to MedDose API!",
    status: "Server is running"
  });
});

app.use((error, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  logServerError("Unhandled API request error", error);
  const status =
    error.type === "entity.too.large"
      ? 413
      : error.status === 400 || error.status === 403
        ? error.status
        : 500;
  const message =
    status === 413
      ? "Request body exceeds the allowed size"
      : status === 403
        ? "Origin is not allowed"
        : status === 400
          ? "Invalid request"
          : "Internal server error";

  return res.status(status).json({ success: false, message });
});

// Start server
const startServer = async () => {
  await connectDB();

  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`MedDose server running on port ${PORT}`);
  });
};

startServer().catch((error) => {
  logServerError("MedDose startup failed", error);
  process.exit(1);
});
