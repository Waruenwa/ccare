const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getCallCenterRole,
  requireCallCenterAgent,
  requireCallCenterHead,
  requireCallCenterRole,
  requireCollectorRole,
  requireCustomerSearchRole,
  requireScheduleManager,
} = require("../middleware/callcenter-role.middleware");

function runMiddleware(middleware, user) {
  let nextError = null;
  let nextCalled = false;

  middleware({ user }, {}, (error) => {
    nextError = error || null;
    nextCalled = true;
  });

  return {
    nextCalled,
    nextError,
  };
}

test("getCallCenterRole accepts ccare operational roles", () => {
  assert.equal(getCallCenterRole({ Role_ccare: "head" }), "head");
  assert.equal(getCallCenterRole({ Role_ccare: "callcenter" }), "callcenter");
  assert.equal(getCallCenterRole({ Role_ccare: "collector" }), "collector");
  assert.equal(getCallCenterRole({ Role_ccare: "HEAD" }), "head");
  assert.equal(getCallCenterRole({ Role_ccare: "" }), "");
  assert.equal(getCallCenterRole({ Role_ccare: "agent" }), "");
});

test("requireCallCenterRole rejects missing or invalid Role_ccare with 403", () => {
  const missingResult = runMiddleware(requireCallCenterRole, {});
  const invalidResult = runMiddleware(requireCallCenterRole, { Role_ccare: "agent" });

  assert.equal(missingResult.nextError.statusCode, 403);
  assert.equal(invalidResult.nextError.statusCode, 403);
});

test("requireCallCenterRole allows callcenter and head", () => {
  const callcenterResult = runMiddleware(requireCallCenterRole, {
    Role_ccare: "callcenter",
  });
  const headResult = runMiddleware(requireCallCenterRole, {
    Role_ccare: "head",
  });
  const collectorResult = runMiddleware(requireCallCenterRole, {
    Role_ccare: "collector",
  });

  assert.equal(callcenterResult.nextCalled, true);
  assert.equal(callcenterResult.nextError, null);
  assert.equal(headResult.nextCalled, true);
  assert.equal(headResult.nextError, null);
  assert.equal(collectorResult.nextError.statusCode, 403);
});

test("requireCustomerSearchRole allows collector, callcenter, and head", () => {
  const collectorResult = runMiddleware(requireCustomerSearchRole, {
    Role_ccare: "collector",
  });
  const callcenterResult = runMiddleware(requireCustomerSearchRole, {
    Role_ccare: "callcenter",
  });
  const headResult = runMiddleware(requireCustomerSearchRole, {
    Role_ccare: "head",
  });

  assert.equal(collectorResult.nextError, null);
  assert.equal(callcenterResult.nextError, null);
  assert.equal(headResult.nextError, null);
});

test("requireCollectorRole allows only collector", () => {
  const collectorResult = runMiddleware(requireCollectorRole, {
    Role_ccare: "collector",
  });
  const callcenterResult = runMiddleware(requireCollectorRole, {
    Role_ccare: "callcenter",
  });

  assert.equal(collectorResult.nextError, null);
  assert.equal(callcenterResult.nextError.statusCode, 403);
});

test("requireScheduleManager allows only head", () => {
  const headResult = runMiddleware(requireScheduleManager, {
    Role_ccare: "head",
  });
  const callcenterResult = runMiddleware(requireScheduleManager, {
    Role_ccare: "callcenter",
  });

  assert.equal(headResult.nextError, null);
  assert.equal(callcenterResult.nextError.statusCode, 403);
});

test("requireCallCenterAgent allows only callcenter", () => {
  const callcenterResult = runMiddleware(requireCallCenterAgent, {
    Role_ccare: "callcenter",
  });
  const headResult = runMiddleware(requireCallCenterAgent, {
    Role_ccare: "head",
  });

  assert.equal(callcenterResult.nextError, null);
  assert.equal(headResult.nextError.statusCode, 403);
});

test("requireCallCenterHead allows only head", () => {
  const headResult = runMiddleware(requireCallCenterHead, {
    Role_ccare: "head",
  });
  const callcenterResult = runMiddleware(requireCallCenterHead, {
    Role_ccare: "callcenter",
  });

  assert.equal(headResult.nextError, null);
  assert.equal(callcenterResult.nextError.statusCode, 403);
});
