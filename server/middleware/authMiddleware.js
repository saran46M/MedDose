
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { isObjectId } = require("../utils/requestValidation");

const protect = async (req, res, next) => {
  const authorization = req.headers.authorization;
  const match =
    typeof authorization === "string"
      ? /^Bearer ([^\s]+)$/i.exec(authorization)
      : null;
  if (!match) {
    return res.status(401).json({
      success: false,
      message: "Not authorized. Please login."
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"]
    });
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token."
    });
  }

  if (
    !decoded ||
    typeof decoded.exp !== "number" ||
    decoded.exp <= Math.floor(Date.now() / 1000) ||
    !isObjectId(decoded.id)
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token."
    });
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token."
    });
  }

  req.user = user;
  return next();
};

const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action."
      });
    }

    next();
  };
};


module.exports = { protect, requireRole  };
