function getInternalBaseUrl() {
  return (process.env.INTERNAL_LINE_API_BASE_URL || "http://localhost:4000").replace(
    /\/$/,
    ""
  );
}

async function requestInternalLineApi(path, payload) {
  const response = await fetch(`${getInternalBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(process.env.INTERNAL_LINE_API_TOKEN
        ? { "x-internal-line-token": process.env.INTERNAL_LINE_API_TOKEN }
        : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(
      data?.error || `Internal LINE API failed with ${response.status}`
    );
    error.statusCode = response.status;
    throw error;
  }

  return data;
}

function verifyCustomer(payload) {
  return requestInternalLineApi("/api/internal/line/verify-customer", payload);
}

function createCase(payload) {
  return requestInternalLineApi("/api/internal/line/cases", payload);
}

function getCaseStatus(payload) {
  return requestInternalLineApi("/api/internal/line/cases/status", payload);
}

function saveInboundMessage(payload) {
  return requestInternalLineApi("/api/internal/line/messages/inbound", payload);
}

function recordSatisfactionRating(payload) {
  return requestInternalLineApi("/api/internal/line/cases/rating", payload);
}

module.exports = {
  createCase,
  getCaseStatus,
  recordSatisfactionRating,
  saveInboundMessage,
  verifyCustomer,
};
