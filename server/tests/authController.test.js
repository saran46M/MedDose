const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const authController = require("../controllers/authController");

const secret = "unit-test-auth-controller-secret";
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

test("rejects malformed registration bodies without querying the database", async (t) => {
  const originalFindOne = User.findOne;
  User.findOne = async () => {
    assert.fail("malformed registration must be rejected before lookup");
  };
  t.after(() => {
    User.findOne = originalFindOne;
  });

  const response = createResponse();
  await authController.register({ body: null }, response);
  assert.equal(response.statusCode, 400);
});

test("does not reveal duplicate email addresses during registration", async (t) => {
  const originalFindOne = User.findOne;
  User.findOne = async () => ({ _id: userId });
  t.after(() => {
    User.findOne = originalFindOne;
  });

  const response = createResponse();
  await authController.register({
    body: {
      name: "Caregiver",
      email: "known@example.test",
      password: "caregiver-password"
    }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Unable to register with those details");
  assert.equal(response.body.message.includes("known@example.test"), false);
});

test("registers caregivers and returns only the safe user fields", async (t) => {
  const originalFindOne = User.findOne;
  const originalCreate = User.create;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  User.findOne = async () => null;
  User.create = async (input) => ({
    _id: userId,
    name: input.name,
    email: input.email,
    role: input.role,
    password: "hashed-password"
  });
  t.after(() => {
    User.findOne = originalFindOne;
    User.create = originalCreate;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  const response = createResponse();
  await authController.register({
    body: {
      name: "  Caregiver Name  ",
      email: "CARE@example.test",
      password: "caregiver-password",
      role: "patient"
    }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.user.role, "caregiver");
  assert.equal(response.body.user.name, "Caregiver Name");
  assert.equal(response.body.user.email, "care@example.test");
  assert.equal(
    Object.prototype.hasOwnProperty.call(response.body.user, "password"),
    false
  );
  assert.equal(jwt.verify(response.body.token, secret).id, userId);
});

test("uses a generic login failure and does not return database error details", async (t) => {
  const originalFindOne = User.findOne;
  User.findOne = () => ({
    select: async () => {
      throw new Error("private database detail");
    }
  });
  t.after(() => {
    User.findOne = originalFindOne;
  });

  const response = createResponse();
  await authController.login({
    body: {
      email: "caregiver@example.test",
      password: "caregiver-password"
    }
  }, response);

  assert.equal(response.statusCode, 500);
  assert.equal(response.body.message, "Login failed");
  assert.equal(
    Object.prototype.hasOwnProperty.call(response.body, "error"),
    false
  );
  assert.equal(JSON.stringify(response.body).includes("private database detail"), false);
});

test("hashes passwords with the User model's save hook without a database", async () => {
  const user = new User({
    name: "Caregiver",
    email: "caregiver@example.test",
    password: "caregiver-password",
    role: "caregiver"
  });

  await User.schema.s.hooks.execPre("save", user, []);

  assert.notEqual(user.password, "caregiver-password");
  assert.equal(await bcrypt.compare("caregiver-password", user.password), true);
});

test("logs in with valid credentials and returns a signed token", async (t) => {
  const originalFindOne = User.findOne;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  const user = {
    _id: userId,
    name: "Caregiver",
    email: "caregiver@example.test",
    role: "caregiver",
    comparePassword: async (password) => password === "caregiver-password"
  };
  User.findOne = () => ({
    select: async (fields) => {
      assert.equal(fields, "+password");
      return user;
    }
  });
  t.after(() => {
    User.findOne = originalFindOne;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  const response = createResponse();
  await authController.login({
    body: {
      email: " CAREGIVER@example.test ",
      password: "caregiver-password"
    }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(jwt.verify(response.body.token, secret).id, userId);
  assert.deepEqual(response.body.user, {
    id: userId,
    name: "Caregiver",
    email: "caregiver@example.test",
    role: "caregiver"
  });
});

test("rejects an incorrect password with the generic credential response", async (t) => {
  const originalFindOne = User.findOne;
  User.findOne = () => ({
    select: async () => ({
      comparePassword: async () => false
    })
  });
  t.after(() => {
    User.findOne = originalFindOne;
  });

  const response = createResponse();
  await authController.login({
    body: {
      email: "caregiver@example.test",
      password: "wrong-password"
    }
  }, response);

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.message, "Invalid email or password");
});
