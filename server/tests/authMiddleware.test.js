const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect, requireRole } = require("../middleware/authMiddleware");

const secret = "unit-test-jwt-secret-that-is-not-production";
const userId = "507f1f77bcf86cd799439011";

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

test("rejects missing and malformed bearer tokens before querying users", async (t) => {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  process.env.JWT_SECRET = secret;
  User.findById = async () => {
    throw new Error("User lookup should not run");
  };
  t.after(() => {
    User.findById = originalFindById;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  for (const authorization of [undefined, "Bearer", "Basic token", "Bearer a b"]) {
    const response = createResponse();
    await protect({ headers: { authorization } }, response, () => {
      assert.fail("next should not be called for malformed authorization");
    });
    assert.equal(response.statusCode, 401);
  }
});

test("rejects invalid, expired, and non-expiring signed tokens", async (t) => {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  process.env.JWT_SECRET = secret;
  User.findById = async () => {
    throw new Error("User lookup should not run");
  };
  t.after(() => {
    User.findById = originalFindById;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  const tokens = [
    "not-a-jwt",
    jwt.sign({ id: userId }, secret, { expiresIn: "-1s" }),
    jwt.sign({ id: userId }, secret)
  ];
  for (const token of tokens) {
    const response = createResponse();
    await protect(
      { headers: { authorization: `Bearer ${token}` } },
      response,
      () => assert.fail("next should not be called for an invalid token")
    );
    assert.equal(response.statusCode, 401);
  }
});

test("passes database failures to Express instead of treating them as invalid tokens", async (t) => {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  process.env.JWT_SECRET = secret;
  User.findById = async () => {
    throw new Error("database unavailable");
  };
  t.after(() => {
    User.findById = originalFindById;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  const token = jwt.sign({ id: userId }, secret, { expiresIn: "7d" });
  await assert.rejects(
    protect(
      { headers: { authorization: `Bearer ${token}` } },
      createResponse(),
      () => {}
    ),
    /database unavailable/
  );
});

test("authenticates valid signed tokens and enforces caregiver roles", async (t) => {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  process.env.JWT_SECRET = secret;
  const user = { _id: userId, role: "caregiver" };
  User.findById = async (id) => {
    assert.equal(id, userId);
    return user;
  };
  t.after(() => {
    User.findById = originalFindById;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  const response = createResponse();
  const token = jwt.sign({ id: userId }, secret, { expiresIn: "7d" });
  let nextCalled = false;
  await protect(
    { headers: { authorization: `Bearer ${token}` } },
    response,
    () => {
      nextCalled = true;
    }
  );
  assert.equal(nextCalled, true);

  let roleNextCalled = false;
  requireRole("caregiver")(
    { user },
    response,
    () => {
      roleNextCalled = true;
    }
  );
  assert.equal(roleNextCalled, true);

  const deniedResponse = createResponse();
  requireRole("caregiver")(
    { user: { role: "patient" } },
    deniedResponse,
    () => assert.fail("non-caregivers must not pass the role guard")
  );
  assert.equal(deniedResponse.statusCode, 403);
});
