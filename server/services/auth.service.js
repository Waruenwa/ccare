const env = require("../config/env");

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function buildAuthUrl(path) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${env.authApiBaseUrl}${normalizedPath}`;
}

function normalizeRole(rawRole) {
  const role = String(rawRole || "").trim().toUpperCase();

  if (role === "HEAD") {
    return "SUPERVISOR";
  }

  if (role === "CALLCENTER") {
    return "AGENT";
  }

  if (role === "COLLECTOR") {
    return "COLLECTOR";
  }

  if (role === "ADMIN" || role === "SYSTEMADMIN") {
    return "ADMIN";
  }

  if (role === "SUPERVISOR") {
    return "SUPERVISOR";
  }

  return "AGENT";
}

function normalizeCallCenterRole(rawRole) {
  const role = String(rawRole || "").trim().toLowerCase();

  if (role === "head" || role === "callcenter" || role === "collector") {
    return role;
  }

  return null;
}

function getCallCenterRoleSource(user) {
  return (
    user.Role_ccare ||
    user.role_ccare ||
    user.ROLE_CCARE ||
    user.Role_Ccare ||
    user.Role ||
    user.role ||
    user.roleCcare ||
    user.callCenterRole
  );
}

function normalizeUserId(rawId) {
  const id = String(rawId || "").trim();

  if (!id) {
    throw createHttpError(401, "Authenticated user ID is invalid");
  }

  return id;
}

function normalizeUser(rawUser) {
  const user = rawUser || {};
  const callCenterRole = normalizeCallCenterRole(getCallCenterRoleSource(user));

  return {
    id: normalizeUserId(user.id || user.UserID),
    username: String(user.username || user.EUserName || "").trim(),
    displayName: String(
      user.displayName || user.TUserName || user.Name || user.EUserName || ""
    ).trim(),
    Role_ccare: callCenterRole,
    role_ccare: callCenterRole,
    role: normalizeRole(
      user.role || user.CM_UserType || user.Position || getCallCenterRoleSource(user)
    ),
  };
}

function normalizeLoginResponse(authResponse) {
  if (!authResponse || authResponse.status !== true) {
    throw createHttpError(401, "Invalid username or password");
  }

  const accessToken = authResponse.accessToken || authResponse.token;

  if (!accessToken) {
    throw createHttpError(502, "Authentication API did not return an access token");
  }

  return {
    accessToken,
    user: normalizeUser(authResponse.user || authResponse.data),
  };
}

async function requestAuthApi(url, options) {
  try {
    return await fetch(url, options);
  } catch (error) {
    throw createHttpError(503, "Authentication API is unavailable");
  }
}

async function loginStaff(credentials) {
  const { EUserName } = credentials || {};
  const password = credentials?.UserPassword || credentials?.UserPassWord;

  if (!EUserName || !password) {
    throw createHttpError(400, "EUserName and UserPassWord are required");
  }

  const response = await requestAuthApi(buildAuthUrl(env.authLoginPath), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      EUserName,
      UserPassword: password,
    }),
  });

  if (!response.ok) {
    throw createHttpError(401, "Invalid username or password");
  }

  const authResponse = await response.json();
  return normalizeLoginResponse(authResponse);
}

async function validateAccessToken(accessToken) {
  if (!accessToken) {
    throw createHttpError(401, "Missing access token");
  }

  const response = await requestAuthApi(buildAuthUrl(env.authProfilePath), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw createHttpError(401, "Invalid access token");
  }

  const authResponse = await response.json();

  if (!authResponse || authResponse.status !== true) {
    throw createHttpError(401, "Invalid access token");
  }

  return normalizeUser(authResponse.user || authResponse.data);
}

module.exports = {
  loginStaff,
  validateAccessToken,
};
