const crypto = require("crypto");
const env = require("../config/env");

const LINE_PUSH_MESSAGE_URL = "https://api.line.me/v2/bot/message/push";
const LINE_REPLY_MESSAGE_URL = "https://api.line.me/v2/bot/message/reply";
const LINE_LOADING_START_URL = "https://api.line.me/v2/bot/chat/loading/start";
const LINE_MESSAGE_CONTENT_URL = "https://api-data.line.me/v2/bot/message";
const LINE_ID_TOKEN_VERIFY_URL = "https://api.line.me/oauth2/v2.1/verify";
const LINE_LOGIN_AUTHORIZE_URL = "https://access.line.me/oauth2/v2.1/authorize";
const LINE_LOGIN_TOKEN_URL = "https://api.line.me/oauth2/v2.1/token";

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function verifyWebhookSignature(rawBody, signature) {
  if (!env.lineChannelSecret) {
    throw createHttpError(500, "LINE channel secret is not configured");
  }

  if (!signature || !Buffer.isBuffer(rawBody)) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac("sha256", env.lineChannelSecret)
    .update(rawBody)
    .digest("base64");

  const expectedBuffer = Buffer.from(expectedSignature);
  const actualBuffer = Buffer.from(signature);

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

async function pushTextMessage(lineUserId, messageText) {
  return pushMessages(lineUserId, [
    {
      type: "text",
      text: messageText,
    },
  ]);
}

async function pushMessages(lineUserId, messages) {
  if (!env.lineChannelAccessToken) {
    throw createHttpError(500, "LINE channel access token is not configured");
  }

  if (!lineUserId || !Array.isArray(messages) || messages.length === 0) {
    return;
  }

  const response = await fetch(LINE_PUSH_MESSAGE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.lineChannelAccessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: lineUserId,
      messages,
    }),
  });

  if (!response.ok) {
    const error = createHttpError(
      response.status,
      "LINE Messaging API request failed"
    );
    error.lineStatusCode = response.status;
    throw error;
  }
}

async function displayLoadingAnimation(chatId, loadingSeconds = 10) {
  if (!env.lineChannelAccessToken) {
    throw createHttpError(500, "LINE channel access token is not configured");
  }

  if (!chatId) {
    return;
  }

  const response = await fetch(LINE_LOADING_START_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.lineChannelAccessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      chatId,
      loadingSeconds,
    }),
  });

  if (!response.ok) {
    const error = createHttpError(
      response.status,
      "LINE Messaging API loading animation request failed"
    );
    error.lineStatusCode = response.status;
    throw error;
  }
}

async function getMessageContent(messageId) {
  if (!env.lineChannelAccessToken) {
    throw createHttpError(500, "LINE channel access token is not configured");
  }

  if (!messageId) {
    throw createHttpError(400, "LINE message ID is required");
  }

  const response = await fetch(`${LINE_MESSAGE_CONTENT_URL}/${messageId}/content`, {
    headers: {
      Authorization: `Bearer ${env.lineChannelAccessToken}`,
    },
  });

  if (!response.ok) {
    const error = createHttpError(
      response.status,
      "LINE Messaging API content request failed"
    );
    error.lineStatusCode = response.status;
    throw error;
  }

  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") || "",
  };
}

function buildTextMessage(text, quickReply) {
  return {
    type: "text",
    text,
    ...(quickReply ? { quickReply } : {}),
  };
}

async function replyTextMessage(replyToken, messageText, quickReply) {
  if (!env.lineChannelAccessToken) {
    throw createHttpError(500, "LINE channel access token is not configured");
  }

  if (!replyToken) {
    return;
  }

  const response = await fetch(LINE_REPLY_MESSAGE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.lineChannelAccessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      replyToken,
      messages: [buildTextMessage(messageText, quickReply)],
    }),
  });

  if (!response.ok) {
    const error = createHttpError(
      response.status,
      "LINE Messaging API reply request failed"
    );
    error.lineStatusCode = response.status;
    throw error;
  }
}

async function verifyLineIdToken(idToken, expectedNonce) {
  if (!env.lineLoginChannelId) {
    throw createHttpError(500, "LINE Login channel ID is not configured");
  }

  const params = new URLSearchParams();
  params.set("id_token", idToken);
  params.set("client_id", env.lineLoginChannelId);

  const response = await fetch(LINE_ID_TOKEN_VERIFY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.sub) {
    throw createHttpError(401, "Invalid LINE login token");
  }

  if (expectedNonce && data.nonce !== expectedNonce) {
    throw createHttpError(401, "Invalid LINE login nonce");
  }

  return {
    lineUserId: data.sub,
    displayName: data.name || "LINE User",
    pictureUrl: data.picture || null,
  };
}

function createLineLoginAuthorizeUrl({ state, nonce }) {
  if (!env.lineLoginChannelId) {
    throw createHttpError(500, "LINE Login channel ID is not configured");
  }

  if (!env.lineLoginCallbackUrl) {
    throw createHttpError(500, "LINE Login callback URL is not configured");
  }

  const params = new URLSearchParams();
  params.set("response_type", "code");
  params.set("client_id", env.lineLoginChannelId);
  params.set("redirect_uri", env.lineLoginCallbackUrl);
  params.set("state", state);
  params.set("scope", "profile openid");
  params.set("nonce", nonce);
  params.set("bot_prompt", "normal");

  return `${LINE_LOGIN_AUTHORIZE_URL}?${params.toString()}`;
}

async function exchangeLineLoginCode(code) {
  if (!env.lineLoginChannelId || !env.lineLoginChannelSecret) {
    throw createHttpError(500, "LINE Login channel credentials are not configured");
  }

  if (!env.lineLoginCallbackUrl) {
    throw createHttpError(500, "LINE Login callback URL is not configured");
  }

  const params = new URLSearchParams();
  params.set("grant_type", "authorization_code");
  params.set("code", code);
  params.set("redirect_uri", env.lineLoginCallbackUrl);
  params.set("client_id", env.lineLoginChannelId);
  params.set("client_secret", env.lineLoginChannelSecret);

  const response = await fetch(LINE_LOGIN_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.id_token) {
    throw createHttpError(401, "LINE Login authorization failed");
  }

  return data;
}

module.exports = {
  createLineLoginAuthorizeUrl,
  displayLoadingAnimation,
  exchangeLineLoginCode,
  getMessageContent,
  pushMessages,
  pushTextMessage,
  replyTextMessage,
  verifyLineIdToken,
  verifyWebhookSignature,
};
