const env = require("../config/env");

function apiError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function chat({ messages, model = env.geminiModel, timeoutMs = env.geminiTimeoutMs }) {
  if (!env.geminiApiKey) throw apiError(500, "GEMINI_API_KEY is not configured");
  if (!model) throw apiError(500, "GEMINI_MODEL is not configured");

  const systemParts = [];
  const contents = [];
  for (const message of messages || []) {
    const text = String(message.content || "").trim();
    if (!text) continue;
    if (message.role === "system") {
      systemParts.push({ text });
    } else {
      const role = message.role === "assistant" ? "model" : "user";
      const previous = contents.at(-1);
      if (previous?.role === role) previous.parts.push({ text });
      else contents.push({ role, parts: [{ text }] });
    }
  }
  // A limited history may begin with a previous bot reply.
  while (contents[0]?.role === "model") contents.shift();
  if (!contents.length) throw apiError(400, "Gemini requires a user message");

  const controller = new AbortController();
  const duration = Number(timeoutMs);
  const timer = setTimeout(() => controller.abort(),
    Number.isFinite(duration) && duration > 0 ? duration : 90000);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiApiKey },
        body: JSON.stringify({
          contents,
          ...(systemParts.length ? { systemInstruction: { parts: systemParts } } : {}),
        }),
        signal: controller.signal,
      }
    );
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      // Do not log the request headers or API key.
      const detail = String(data?.error?.message || "Request failed")
        .split(env.geminiApiKey).join("[REDACTED]");
      throw apiError(response.status, `Gemini API ${response.status}: ${detail}`);
    }
    const candidate = data?.candidates?.[0];
    if (data?.promptFeedback?.blockReason ||
        (candidate?.finishReason && candidate.finishReason !== "STOP")) {
      throw apiError(502, `Gemini response not completed: ${data?.promptFeedback?.blockReason || candidate.finishReason}`);
    }
    const text = (candidate?.content?.parts || [])
      .filter((part) => !part.thought && typeof part.text === "string")
      .map((part) => part.text).join("").trim();
    if (!text) throw apiError(502, "Gemini returned an empty response");
    return text;
  } catch (error) {
    if (error?.name === "AbortError") error = apiError(504, "Gemini request timed out");
    error.aiProvider = "gemini";
    error.aiModel = model;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { chat };
