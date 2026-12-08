const fs = require("fs");
const path = require("path");

const projectRoot = path.join(__dirname, "..", "..");
const envPath = path.join(projectRoot, ".env");

function loadDotEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex === -1) {
      continue;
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
  }
}

loadDotEnvFile(envPath);

const lineWebhookPath = "/api/line/webhook";
const lineLoginCallbackPath = "/api/line/customer/login/callback";
const publicBaseUrl = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");

module.exports = {
  port: Number(process.env.PORT || 4001),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:3001",
  publicBaseUrl,
  lineWebhookPath,
  lineLoginCallbackPath,
  publicWebhookUrl: publicBaseUrl ? `${publicBaseUrl}${lineWebhookPath}` : "",
  lineLoginCallbackUrl:
    process.env.LINE_LOGIN_CALLBACK_URL ||
    (publicBaseUrl ? `${publicBaseUrl}${lineLoginCallbackPath}` : ""),
  lineChannelSecret: process.env.LINE_CHANNEL_SECRET || "",
  lineChannelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || "",
  lineLoginChannelId: process.env.LINE_LOGIN_CHANNEL_ID || "",
  lineLoginChannelSecret: process.env.LINE_LOGIN_CHANNEL_SECRET || "",
  ollamaBaseUrl: (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:7200").replace(
    /\/$/,
    ""
  ),
  ollamaModel:
    process.env.OLLAMA_MODEL ||
    "scb10x/llama3.1-typhoon2-8b-instruct:latest",
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 90000),
  paymentReminderEnabled:
    String(process.env.PAYMENT_REMINDER_ENABLED || "true").toLowerCase() !==
    "false",
  paymentReminderTime: process.env.PAYMENT_REMINDER_TIME || "08:30",
  paymentReminderTimezone:
    process.env.PAYMENT_REMINDER_TIMEZONE || "Asia/Bangkok",
};
