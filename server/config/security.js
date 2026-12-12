const developmentOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173"
];

const configurationError = (code) => {
  const error = new Error("Invalid server security configuration");
  error.code = code;
  return error;
};

const parseOrigins = (value, production) => {
  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  return value.split(",").map((entry) => {
    const origin = entry.trim();
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw configurationError("INVALID_CORS_ORIGINS");
    }

    if (
      parsed.origin !== origin ||
      !["http:", "https:"].includes(parsed.protocol) ||
      (production && parsed.protocol !== "https:")
    ) {
      throw configurationError("INVALID_CORS_ORIGINS");
    }
    return origin;
  });
};

const validateSecurityConfig = (env = process.env) => {
  const production = env.NODE_ENV === "production";
  const secret = env.JWT_SECRET;
  if (typeof secret !== "string" || !secret.trim()) {
    throw configurationError("MISSING_JWT_SECRET");
  }
  if (production && Buffer.byteLength(secret.trim(), "utf8") < 32) {
    throw configurationError("WEAK_JWT_SECRET");
  }

  const configuredOrigins = parseOrigins(env.CORS_ORIGINS, production);
  if (production && configuredOrigins.length === 0) {
    throw configurationError("MISSING_CORS_ORIGINS");
  }

  return {
    allowedOrigins: [
      ...new Set([
        ...configuredOrigins,
        ...(production ? [] : developmentOrigins)
      ])
    ],
    production
  };
};

module.exports = { parseOrigins, validateSecurityConfig };
