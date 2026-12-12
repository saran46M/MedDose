const objectIdPattern = /^[0-9a-f]{24}$/i;

const isObjectId = (value) =>
  typeof value === "string" && objectIdPattern.test(value);

const isJsonObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value);

module.exports = { isJsonObject, isObjectId };
