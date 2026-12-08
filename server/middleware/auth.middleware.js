const authService = require("../services/auth.service");

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function requireAuth(req, res, next) {
  try {
    const authorization = req.get("authorization") || "";
    const [scheme, token] = authorization.split(" ");

    if (scheme !== "Bearer" || !token) {
      throw createHttpError(401, "Missing access token");
    }

    req.user = await authService.validateAccessToken(token);
    return next();
  } catch (error) {
    error.statusCode = 401;
    return next(error);
  }
}

function requireRole(...allowedRoles) {
  const allowed = allowedRoles.map((role) => String(role).toUpperCase());

  return function roleMiddleware(req, res, next) {
    const role = String(req.user?.role || "").toUpperCase();

    if (!allowed.includes(role)) {
      return next(createHttpError(403, "Forbidden"));
    }

    return next();
  };
}

module.exports = {
  requireAuth,
  requireRole,
};
