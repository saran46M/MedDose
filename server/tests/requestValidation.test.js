const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseOrigins,
  validateSecurityConfig
} = require("../config/security");
const { isJsonObject, isObjectId } = require("../utils/requestValidation");

test("accepts only canonical 24-character hexadecimal ObjectIds", () => {
  assert.equal(isObjectId("507f1f77bcf86cd799439011"), true);
  assert.equal(isObjectId("507F1F77BCF86CD799439011"), true);
  assert.equal(isObjectId("507f1f77bcf86cd79943901"), false);
  assert.equal(isObjectId("abcdefghijkl"), false);
  assert.equal(isObjectId(["507f1f77bcf86cd799439011"]), false);
});

test("accepts JSON objects but rejects arrays and primitives", () => {
  assert.equal(isJsonObject({ email: "caregiver@example.test" }), true);
  assert.equal(isJsonObject([]), false);
  assert.equal(isJsonObject(null), false);
  assert.equal(isJsonObject("invalid"), false);
});

test("requires a JWT secret and a strong secret plus HTTPS origins in production", () => {
  assert.throws(
    () => validateSecurityConfig({ NODE_ENV: "development" }),
    (error) => error.code === "MISSING_JWT_SECRET"
  );
  assert.throws(
    () => validateSecurityConfig({
      NODE_ENV: "production",
      JWT_SECRET: "short",
      CORS_ORIGINS: "https://meddose.example"
    }),
    (error) => error.code === "WEAK_JWT_SECRET"
  );
  assert.throws(
    () => validateSecurityConfig({
      NODE_ENV: "production",
      JWT_SECRET: "a".repeat(32),
      CORS_ORIGINS: "http://meddose.example"
    }),
    (error) => error.code === "INVALID_CORS_ORIGINS"
  );
});

test("loads explicit production origins and local development defaults", () => {
  const production = validateSecurityConfig({
    NODE_ENV: "production",
    JWT_SECRET: "a".repeat(32),
    CORS_ORIGINS: "https://meddose.example,https://care.example"
  });
  assert.deepEqual(production.allowedOrigins, [
    "https://meddose.example",
    "https://care.example"
  ]);
  assert.throws(
    () => parseOrigins("*", false),
    (error) => error.code === "INVALID_CORS_ORIGINS"
  );

  const development = validateSecurityConfig({
    NODE_ENV: "development",
    JWT_SECRET: "development-only-secret",
    CORS_ORIGINS: "http://localhost:3000"
  });
  assert.deepEqual(development.allowedOrigins, [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173"
  ]);
});
