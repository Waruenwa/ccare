const crypto = require("crypto");

const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 15 * 60 * 1000;

const loginStates = new Map();
const loginSessions = new Map();

function now() {
  return Date.now();
}

function createToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function removeExpiredEntries() {
  const currentTime = now();

  for (const [state, value] of loginStates.entries()) {
    if (value.expiresAt <= currentTime) {
      loginStates.delete(state);
    }
  }

  for (const [sessionId, value] of loginSessions.entries()) {
    if (value.expiresAt <= currentTime) {
      loginSessions.delete(sessionId);
    }
  }
}

function createLoginState(options = {}) {
  removeExpiredEntries();

  const state = createToken();
  const nonce = createToken();

  loginStates.set(state, {
    nonce,
    registrationDraft: options.registrationDraft || null,
    expiresAt: now() + STATE_TTL_MS,
  });

  return { state, nonce };
}

function consumeLoginState(state) {
  removeExpiredEntries();

  const value = loginStates.get(state);
  loginStates.delete(state);

  if (!value || value.expiresAt <= now()) {
    return null;
  }

  return value;
}

function createLineLoginSession(profile, options = {}) {
  removeExpiredEntries();

  const sessionId = createToken();

  loginSessions.set(sessionId, {
    profile,
    registrationResult: options.registrationResult || null,
    expiresAt: now() + SESSION_TTL_MS,
  });

  return sessionId;
}

function getLineLoginSession(sessionId) {
  removeExpiredEntries();

  const value = loginSessions.get(sessionId);

  if (!value || value.expiresAt <= now()) {
    loginSessions.delete(sessionId);
    return null;
  }

  return {
    profile: value.profile,
    registrationResult: value.registrationResult,
  };
}

module.exports = {
  consumeLoginState,
  createLineLoginSession,
  createLoginState,
  getLineLoginSession,
};
