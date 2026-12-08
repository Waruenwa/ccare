const fs = require("fs");
const path = require("path");

const envPath = path.join(__dirname, "..", ".env");

function loadDotEnvFile() {
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);

  lines.forEach((line) => {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex === -1) {
      return;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  });
}

loadDotEnvFile();

const lineWebhookPath = "/api/line/webhook";
const lineLoginCallbackPath = "/api/line/customer/login/callback";
const publicBaseUrl = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");

module.exports = {
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:3000",
  publicBaseUrl,
  lineWebhookPath,
  lineLoginCallbackPath,
  publicWebhookUrl: publicBaseUrl ? `${publicBaseUrl}${lineWebhookPath}` : "",
  lineLoginCallbackUrl: process.env.LINE_LOGIN_CALLBACK_URL || (publicBaseUrl ? `${publicBaseUrl}${lineLoginCallbackPath}` : ""),
  authApiBaseUrl: (process.env.AUTH_API_BASE_URL || "http://localhost:5900").replace(/\/$/, ""),
  authLoginPath: process.env.AUTH_LOGIN_PATH || "/login",
  authProfilePath: process.env.AUTH_PROFILE_PATH || "/getprofile",
  lineChannelSecret: process.env.LINE_CHANNEL_SECRET || "",
  lineChannelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || "",
  lineLoginChannelId: process.env.LINE_LOGIN_CHANNEL_ID || "",
  lineLoginChannelSecret: process.env.LINE_LOGIN_CHANNEL_SECRET || "",
  aiProvider: (process.env.AI_PROVIDER || "ollama").trim().toLowerCase(),
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 90000),
  ollamaBaseUrl: (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:7200").replace(/\/$/, ""),
  ollamaModel:
    process.env.OLLAMA_MODEL ||
    "scb10x/llama3.1-typhoon2-8b-instruct:latest",
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 90000),
};
