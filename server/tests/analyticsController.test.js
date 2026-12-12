const test = require("node:test");
const assert = require("node:assert/strict");
const Patient = require("../models/Patient");
const analyticsController = require("../controllers/analyticsController");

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

const getDateRange = (days) => {
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10)
  };
};

test("analytics API accepts a 366-day range and returns every calendar day", async (t) => {
  const originalFind = Patient.find;
  Patient.find = () => ({
    select: () => ({
      lean: async () => []
    })
  });
  t.after(() => {
    Patient.find = originalFind;
  });

  const response = createResponse();
  await analyticsController.getAnalyticsReport({
    query: { ...getDateRange(366), timeZone: "UTC" },
    user: { _id: "caregiver-id" }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.daily.length, 366);
});

test("analytics API rejects a 367-day range before querying patient data", async (t) => {
  const originalFind = Patient.find;
  Patient.find = () => {
    assert.fail("out-of-range requests must be rejected before database queries");
  };
  t.after(() => {
    Patient.find = originalFind;
  });

  const response = createResponse();
  await analyticsController.getAnalyticsReport({
    query: { ...getDateRange(367), timeZone: "UTC" },
    user: { _id: "caregiver-id" }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Analytics date ranges cannot exceed 366 days");
});
