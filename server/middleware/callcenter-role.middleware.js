function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getCallCenterRole(user) {
  const role = String(user?.role_ccare || user?.Role_ccare || "").trim().toLowerCase();

  if (role === "head" || role === "callcenter" || role === "collector") {
    return role;
  }

  return "";
}

function requireCallCenterRole(req, _res, next) {
  const role = getCallCenterRole(req.user);

  if (role !== "head" && role !== "callcenter") {
    return next(createHttpError(403, "Forbidden"));
  }

  req.callCenterRole = role;
  return next();
}

function requireCallCenterAgent(req, _res, next) {
  const role = getCallCenterRole(req.user);

  if (role !== "callcenter") {
    return next(createHttpError(403, "Forbidden"));
  }

  req.callCenterRole = role;
  return next();
}

function requireCallCenterHead(req, _res, next) {
  const role = getCallCenterRole(req.user);

  if (role !== "head") {
    return next(createHttpError(403, "Forbidden"));
  }

  req.callCenterRole = role;
  return next();
}

function requireScheduleManager(req, _res, next) {
  const role = getCallCenterRole(req.user);

  if (role !== "head") {
    return next(createHttpError(403, "Forbidden"));
  }

  req.callCenterRole = role;
  return next();
}

function requireCustomerSearchRole(req, _res, next) {
  const role = getCallCenterRole(req.user);

  if (!role) {
    return next(createHttpError(403, "Forbidden"));
  }

  req.callCenterRole = role;
  return next();
}

function requireCollectorRole(req, _res, next) {
  const role = getCallCenterRole(req.user);

  if (role !== "collector") {
    return next(createHttpError(403, "Forbidden"));
  }

  req.callCenterRole = role;
  return next();
}

module.exports = {
  getCallCenterRole,
  requireCallCenterAgent,
  requireCallCenterHead,
  requireCallCenterRole,
  requireCollectorRole,
  requireCustomerSearchRole,
  requireScheduleManager,
};
