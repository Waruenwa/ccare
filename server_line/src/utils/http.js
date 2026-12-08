function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(payload, null, 2));
}

function sendNoContent(res) {
  res.writeHead(204);
  res.end();
}

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    req.on("data", (chunk) => chunks.push(chunk));
    req.on("error", reject);
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

async function readJsonBody(req) {
  const body = await readBody(req);

  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body);
  } catch (_error) {
    throw createHttpError(400, "Request body must be valid JSON");
  }
}

function normalizeDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function normalizeText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

module.exports = {
  createHttpError,
  normalizeDigits,
  normalizeText,
  readJsonBody,
  sendJson,
  sendNoContent,
};
