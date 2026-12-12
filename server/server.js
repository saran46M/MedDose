
const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use("/api/auth", authRoutes);
const patientRoutes = require("./routes/patientRoutes");
app.use("/api/patients", patientRoutes);
const medicationRoutes = require("./routes/medicationRoutes");
app.use("/api/medications", medicationRoutes);
const doseRoutes = require("./routes/doseRoutes");
app.use("/api/doses", doseRoutes);
const refillRoutes = require("./routes/refillRoutes");
app.use("/api/refills", refillRoutes);
const analyticsRoutes = require("./routes/analyticsRoutes");
app.use("/api/analytics", analyticsRoutes);

// Health check API
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to MedDose API!",
    status: "Server is running"
  });
});

// Start server
const startServer = async () => {
  await connectDB();

  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`MedDose server running on port ${PORT}`);
  });
};

startServer();
