const path = require("path");
const mongoose = require("mongoose");

const expectedIndexes = [
  {
    name: "User email",
    collectionName: "users",
    keys: [["email", 1]]
  },
  {
    name: "DoseLog medication + scheduledDate + timeSlot",
    collectionName: "doselogs",
    keys: [
      ["medication", 1],
      ["scheduledDate", 1],
      ["timeSlot", 1]
    ]
  },
  {
    name: "RefillLog requestId",
    collectionName: "refilllogs",
    keys: [["requestId", 1]]
  }
];

const hasExactKeys = (actualKeys, expectedKeys) => {
  const actualEntries = Object.entries(actualKeys || {});
  return (
    actualEntries.length === expectedKeys.length &&
    expectedKeys.every(
      ([field, direction], index) =>
        actualEntries[index]?.[0] === field &&
        actualEntries[index]?.[1] === direction
    )
  );
};

const verifyIndex = (indexes, expected) => {
  const found = indexes.find((index) =>
    hasExactKeys(index.key, expected.keys)
  );

  if (!found) {
    return `${expected.collectionName}: missing expected ${expected.name} unique index with keys ${expected.keys
      .map(([field, direction]) => `${field}:${direction}`)
      .join(", ")}`;
  }
  if (found.unique !== true) {
    return `${expected.collectionName}: expected ${expected.name} index to have unique: true`;
  }
  if (found.sparse === true) {
    return `${expected.collectionName}: expected ${expected.name} index to have sparse: false`;
  }
  if (found.partialFilterExpression !== undefined) {
    return `${expected.collectionName}: expected ${expected.name} index without partialFilterExpression`;
  }
  return null;
};

const verifyAllIndexMetadata = (collectionIndexes) =>
  expectedIndexes.flatMap((expected) => {
    const indexes = collectionIndexes[expected.collectionName];
    if (!Array.isArray(indexes)) {
      return [
        `${expected.collectionName}: unable to read index metadata for expected ${expected.name} index`
      ];
    }
    const error = verifyIndex(indexes, expected);
    return error ? [error] : [];
  });

const verifyDatabaseIndexes = async (connection) => {
  const collectionIndexes = {};
  for (const expected of expectedIndexes) {
    collectionIndexes[expected.collectionName] = await connection.db
      .collection(expected.collectionName)
      .indexes();
  }
  return verifyAllIndexMetadata(collectionIndexes);
};

const runVerifier = async () => {
  const dotenv = require("dotenv");
  dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
  mongoose.set("autoIndex", false);

  if (!process.env.MONGODB_URI) {
    console.error("Set MONGODB_URI in server/.env before running this diagnostic.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
    const errors = await verifyDatabaseIndexes(mongoose.connection);
    if (errors.length) {
      errors.forEach((error) => console.error(error));
      console.error("No database changes were made.");
      process.exitCode = 1;
      return;
    }
    console.log("All required unique indexes are present and correctly configured.");
  } catch {
    console.error(
      "Unable to inspect database indexes. Check database connectivity and read permissions."
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  runVerifier();
}

module.exports = {
  expectedIndexes,
  hasExactKeys,
  verifyAllIndexMetadata,
  verifyDatabaseIndexes,
  verifyIndex
};
