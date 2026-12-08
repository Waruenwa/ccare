export function getCallCenterRole(user) {
  return String(user?.role_ccare || user?.Role_ccare || "").trim().toLowerCase();
}

export function isCallCenterHead(user) {
  return getCallCenterRole(user) === "head";
}

export function isCallCenterAgent(user) {
  return getCallCenterRole(user) === "callcenter";
}

export function isCollector(user) {
  return getCallCenterRole(user) === "collector";
}

export function isCallCenterStaff(user) {
  const role = getCallCenterRole(user);

  return role === "head" || role === "callcenter" || role === "collector";
}

export function getRoleHomePath(user) {
  const role = getCallCenterRole(user);

  if (role === "head") {
    return "/team-dashboard";
  }

  if (role === "callcenter") {
    return "/my-work";
  }

  if (role === "collector") {
    return "/collector-work";
  }

  return "/login";
}

export function canRoleAccessPath(user, path) {
  const role = getCallCenterRole(user);
  const pathname = String(path || "").split("?")[0] || "/";

  if (role === "head") {
    return [
      "/team-dashboard",
      "/case-monitor",
      "/customers",
      "/search",
      "/staff-schedule",
      "/hr-report",
    ].some((allowedPath) => pathname === allowedPath || pathname.startsWith(`${allowedPath}/`));
  }

  if (role === "callcenter") {
    return [
      "/my-work",
      "/my-schedule",
      "/inbox",
      "/arma",
      "/line-chat",
      "/search",
      "/dashboard",
    ].some((allowedPath) => pathname === allowedPath || pathname.startsWith(`${allowedPath}/`));
  }

  if (role === "collector") {
    return ["/collector-work", "/search"].some(
      (allowedPath) => pathname === allowedPath || pathname.startsWith(`${allowedPath}/`)
    );
  }

  return pathname === "/login";
}

export function getSafeRoleRedirectPath(user, requestedPath) {
  return canRoleAccessPath(user, requestedPath) ? requestedPath : getRoleHomePath(user);
}
