const env = require("../config/env");

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getTimeoutMs(timeoutMs) {
  const parsedTimeout = Number(timeoutMs);

  if (Number.isFinite(parsedTimeout) && parsedTimeout > 0) {
    return parsedTimeout;
  }

  return env.ollamaTimeoutMs;
}

async function chat({
  messages,
  model = env.ollamaModel,
  baseUrl = env.ollamaBaseUrl,
  timeoutMs = env.ollamaTimeoutMs,
}) {
  if (!baseUrl) {
    throw createHttpError(500, "OLLAMA_BASE_URL is not configured");
  }

  if (!model) {
    throw createHttpError(500, "OLLAMA_MODEL is not configured");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), getTimeoutMs(timeoutMs));

  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const error = createHttpError(
        response.status,
        data?.error || "Ollama chat request failed"
      );
      error.ollamaStatusCode = response.status;
      throw error;
    }

    const content = String(data?.message?.content || "").trim();

    if (!content) {
      throw createHttpError(502, "Ollama returned an empty response");
    }

    return content;
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeoutError = createHttpError(504, "Ollama request timed out");
      timeoutError.cause = error;
      timeoutError.ollamaBaseUrl = baseUrl;
      timeoutError.ollamaModel = model;
      throw timeoutError;
    }

    error.ollamaBaseUrl = baseUrl;
    error.ollamaModel = model;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  chat,
};
