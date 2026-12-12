const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
mongoose.set("autoIndex", false);

const DoseLog = require("../models/DoseLog");

const verifyDoseLogIndex = async () => {
  if (!process.env.MONGODB_URI) {
    console.error("Set MONGODB_URI in server/.env before running this diagnostic.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });

    const [expectedIndex] = DoseLog.schema.indexes().filter(
      ([keys, options]) =>
        options.unique &&
        keys.medication === 1 &&
        keys.scheduledDate === 1 &&
        keys.timeSlot === 1 &&
        Object.keys(keys).length === 3
    );

    if (!expectedIndex) {
      console.error("DoseLog schema does not declare the required unique index.");
      process.exitCode = 1;
      return;
    }

    const [expectedKeys] = expectedIndex;
    const indexes = await mongoose.connection.db
      .collection(DoseLog.collection.collectionName)
      .indexes();
    const indexExists = indexes.some((index) => {
      const actualKeys = index.key || {};
      return (
        index.unique === true &&
        Object.keys(expectedKeys).length === Object.keys(actualKeys).length &&
        Object.entries(expectedKeys).every(
          ([field, direction]) => actualKeys[field] === direction
        )
      );
    });

    if (!indexExists) {
      console.error(
        "The required unique DoseLog index is missing. No database changes were made."
      );
      process.exitCode = 1;
      return;
    }

    console.log("The required unique DoseLog index is present.");
  } catch {
    console.error(
      "Unable to inspect the DoseLog index. Check database connectivity and read permissions."
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

verifyDoseLogIndex();
