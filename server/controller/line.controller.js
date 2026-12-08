const env = require("../config/env");
const conversationModel = require("../model/conversation.model");
const customerProfileModel = require("../model/customerProfile.model");
const customerSearchModel = require("../model/customerSearch.model");
const lineContactModel = require("../model/lineContact.model");
const messageModel = require("../model/message.model");
const aiConversationService = require("../services/ai-conversation.service");
const customerIntentService = require("../services/customer-intent.service");
const getpayService = require("../services/getpay.service");
const lineService = require("../services/line.service");
const scheduleService = require("../services/schedule.service");
const slipDetectorService = require("../services/slip-detector.service");
const lineLoginSessionStore = require("../store/line-login-session.store");

const CONTACT_AGENT_TEXT = "ติดต่อเจ้าหน้าที่";
const CONTACT_TOPICS = [
  "ข้อมูลทั่วไป",
  "ปัญหาชำระเงิน",
  "ติดตามสถานะรายการ",
  "ติดต่อเรื่องอื่น ๆ",
];
const PAYMENT_SLIP_RECEIVED_MESSAGE =
  "ขอบคุณค่ะ ระบบได้รับหลักฐานการชำระเงินแล้ว ยอดชำระจะมีผลภายใน 2 วันทำการ";
const UNKNOWN_IMAGE_RECEIVED_MESSAGE =
  "ได้รับรูปภาพแล้วค่ะ รบกวนแจ้งเพิ่มเติมว่าต้องการให้น้อง CCare ช่วยเหลือด้านใด";
const GETPAY_NOT_FOUND_MESSAGE =
  "ขออภัยค่ะ ยังไม่พบข้อมูลสำหรับบัญชีนี้ รบกวนติดต่อเจ้าหน้าที่เพื่อตรวจสอบเพิ่มเติมค่ะ";
const GETPAY_UNAVAILABLE_MESSAGE =
  "ขออภัยค่ะ ตอนนี้ยังตรวจสอบข้อมูลบัญชีไม่ได้ชั่วคราว รบกวนลองใหม่อีกครั้งค่ะ";
const GETPAY_QR_MISSING_MESSAGE =
  "พบข้อมูลบัญชีแล้วค่ะ แต่ยังไม่มีข้อมูลคิวอาร์ชำระเงินในระบบ รบกวนติดต่อเจ้าหน้าที่เพื่อตรวจสอบเพิ่มเติมค่ะ";
const GETPAY_RECEIPT_MISSING_MESSAGE =
  "พบข้อมูลบัญชีแล้วค่ะ แต่ยังไม่มีข้อมูลใบเสร็จในระบบ รบกวนติดต่อเจ้าหน้าที่เพื่อตรวจสอบเพิ่มเติมค่ะ";
const LINE_LOADING_SECONDS = 10;
const IMAGE_REPLY_DEBOUNCE_MS = 5000;
const TEXT_IMAGE_WAIT_MS = 3000;
const TEXT_BURST_WAIT_MS = 1200;
const MAX_TEXT_BURST_MESSAGES = 6;
const MAX_TEXT_BURST_CHARS = 1200;
const RECENT_PAYMENT_SLIP_REPLY_MS = 30000;
const RECENT_PAYMENT_INTENT_MS = 5 * 60 * 1000;
const PAYMENT_QR_SELECTION_TTL_MS = 15 * 60 * 1000;
const imageReplyDebounce = new Map();
const pendingTextResponses = new Map();
const recentPaymentSlipReplies = new Map();
const recentPaymentIntents = new Map();
const pendingPaymentQrSelections = new Map();

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

function getCallCenterRole(user) {
  return normalizeRole(user?.role_ccare || user?.Role_ccare);
}

function isHead(user) {
  return getCallCenterRole(user) === "head";
}

function isAgent(user) {
  return getCallCenterRole(user) === "callcenter";
}

function canAccessConversation(user, conversation) {
  if (isHead(user)) {
    return true;
  }

  if (!isAgent(user)) {
    return false;
  }

  return (
    conversation.assignedUserId === user.id ||
    (conversation.status === "OPEN" && conversation.assignedUserId === null)
  );
}

function canModifyConversation(user, conversation) {
  return isAgent(user) && conversation.assignedUserId === user.id;
}

function buildSatisfactionQuickReply(caseNumber) {
  return {
    items: [
      { rating: 3, label: "3 ดาว ดีมาก" },
      { rating: 2, label: "2 ดาว พอใช้" },
      { rating: 1, label: "1 ดาว ไม่ดี" },
    ].map((item) => ({
      type: "action",
      action: {
        type: "postback",
        label: item.label,
        data: `action=rate_case&caseNumber=${encodeURIComponent(caseNumber)}&rating=${item.rating}`,
        displayText: item.label,
      },
    })),
  };
}

async function pushSatisfactionRequest(lineUserId, conversation) {
  if (!conversation?.caseNumber) {
    return;
  }

  await lineService.pushMessages(lineUserId, [
    {
      type: "text",
      text:
        `เคส ${conversation.caseNumber} ได้รับการปิดแล้วค่ะ\n` +
        "ขอรบกวนให้คะแนนการให้บริการของเจ้าหน้าที่",
      quickReply: buildSatisfactionQuickReply(conversation.caseNumber),
    },
  ]);
}

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

function last4(value) {
  return digitsOnly(value).slice(-4);
}

function normalizeText(value) {
  return String(value || "").trim();
}

function getRecordField(record, fieldNames) {
  if (!record || typeof record !== "object") {
    return "";
  }

  const normalizedNames = fieldNames.map((fieldName) =>
    fieldName.toLowerCase()
  );

  for (const [key, value] of Object.entries(record)) {
    if (normalizedNames.includes(key.toLowerCase())) {
      return normalizeText(value);
    }
  }

  return "";
}

function getRecordContractId(record) {
  return getRecordField(record, [
    "CustomerID",
    "customerId",
    "ContractNo",
    "contractNo",
    "ContractNumber",
    "contractNumber",
  ]);
}

function getRecordProductName(record) {
  return (
    getRecordField(record, [
      "TBuyFromName",
      "productName",
      "ProductName",
      "loanName",
      "LoanName",
    ]) || "-"
  );
}

function getRecordPaymentTarget(record) {
  return getRecordField(record, [
    "PaymentUrl",
    "paymentUrl",
    "PaymentURL",
    "payUrl",
    "PayUrl",
    "paymentLink",
    "PaymentLink",
    "QrCode",
    "QRCode",
    "paymentQr",
    "PaymentQR",
  ]);
}

function getRecordBalanceText(record) {
  const balance = getRecordField(record, [
    "Osballance",
    "Osbalance",
    "OSBALANCE",
    "osBalance",
    "outstandingBalance",
    "balance",
  ]);

  if (!balance) {
    return "";
  }

  const amount = Number(String(balance).replace(/,/g, ""));

  if (!Number.isFinite(amount)) {
    return balance;
  }

  return amount.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function cleanupTimedMap(store, now, maxAgeMs) {
  if (store.size <= 100) {
    return;
  }

  for (const [key, value] of store) {
    if (now - value > maxAgeMs) {
      store.delete(key);
    }
  }
}

function cleanupRecentIntentMap(store, now, maxAgeMs) {
  if (store.size <= 100) {
    return;
  }

  for (const [key, value] of store) {
    if (now - value.at > maxAgeMs) {
      store.delete(key);
    }
  }
}

function cleanupExpiringMap(store, now) {
  if (store.size <= 100) {
    return;
  }

  for (const [key, value] of store) {
    if (value?.expiresAt && value.expiresAt < now) {
      store.delete(key);
    }
  }
}

async function startLineLoadingAnimation({
  lineUserId,
  messaging = lineService,
  logger = console,
  loadingSeconds = LINE_LOADING_SECONDS,
}) {
  if (typeof messaging.displayLoadingAnimation !== "function" || !lineUserId) {
    return;
  }

  try {
    await messaging.displayLoadingAnimation(lineUserId, loadingSeconds);
  } catch (error) {
    logger.warn?.("LINE loading animation failed", {
      lineUserId,
      error: error.message,
      lineStatusCode: error.lineStatusCode || null,
    });
  }
}

function shouldDebounceImageReply(lineUserId) {
  const now = Date.now();
  const lastReplyAt = imageReplyDebounce.get(lineUserId);

  if (lastReplyAt && now - lastReplyAt < IMAGE_REPLY_DEBOUNCE_MS) {
    return true;
  }

  imageReplyDebounce.set(lineUserId, now);
  cleanupTimedMap(imageReplyDebounce, now, 30000);

  return false;
}

function markRecentPaymentSlipReply(lineUserId) {
  if (!lineUserId) {
    return;
  }

  const now = Date.now();
  recentPaymentSlipReplies.set(lineUserId, now);
  cleanupTimedMap(
    recentPaymentSlipReplies,
    now,
    RECENT_PAYMENT_SLIP_REPLY_MS
  );
}

function hasRecentPaymentSlipReply(lineUserId) {
  const lastReplyAt = recentPaymentSlipReplies.get(lineUserId);

  if (!lastReplyAt) {
    return false;
  }

  if (Date.now() - lastReplyAt > RECENT_PAYMENT_SLIP_REPLY_MS) {
    recentPaymentSlipReplies.delete(lineUserId);
    return false;
  }

  return true;
}

function markRecentPaymentIntent(lineUserId, intent) {
  if (!lineUserId || !intent) {
    return;
  }

  const now = Date.now();
  recentPaymentIntents.set(lineUserId, {
    intent,
    at: now,
  });
  cleanupRecentIntentMap(recentPaymentIntents, now, RECENT_PAYMENT_INTENT_MS);
}

function getRecentPaymentIntent(lineUserId) {
  const recentIntent = recentPaymentIntents.get(lineUserId);

  if (!recentIntent) {
    return null;
  }

  if (Date.now() - recentIntent.at > RECENT_PAYMENT_INTENT_MS) {
    recentPaymentIntents.delete(lineUserId);
    return null;
  }

  return recentIntent;
}

function setPendingPaymentQrSelection(
  lineUserId,
  { records, citizenId, intent = "payment_qr" }
) {
  if (!lineUserId || !Array.isArray(records) || records.length === 0) {
    return;
  }

  const now = Date.now();
  pendingPaymentQrSelections.set(lineUserId, {
    records,
    citizenId,
    intent,
    expiresAt: now + PAYMENT_QR_SELECTION_TTL_MS,
  });
  cleanupExpiringMap(pendingPaymentQrSelections, now);
}

function getPendingPaymentQrSelection(lineUserId) {
  const pending = pendingPaymentQrSelections.get(lineUserId);

  if (!pending) {
    return null;
  }

  if (pending.expiresAt < Date.now()) {
    pendingPaymentQrSelections.delete(lineUserId);
    return null;
  }

  return pending;
}

function clearPendingPaymentQrSelection(lineUserId) {
  pendingPaymentQrSelections.delete(lineUserId);
}

function findPendingPaymentQrRecord(lineUserId, messageText) {
  const pending = getPendingPaymentQrSelection(lineUserId);
  const selectedContractId = normalizeText(messageText);

  if (!pending || !selectedContractId) {
    return null;
  }

  const record = pending.records.find(
    (item) => getRecordContractId(item) === selectedContractId
  );

  if (!record) {
    return null;
  }

  return {
    intent: pending.intent || "payment_qr",
    record,
  };
}

function isBalanceInquiryText(value) {
  const text = normalizeText(value);

  return [
    /สอบถาม\s*ยอด/i,
    /เช็ก\s*ยอด/i,
    /เช็ค\s*ยอด/i,
    /ขอ\s*ยอด/i,
    /ยอด\s*(ค้าง|ชำระ|ต้องจ่าย|เท่าไร|เท่าไหร่|ทั้งหมด)/i,
    /ค้าง\s*ชำระ/i,
    /ต้อง\s*จ่าย/i,
    /balance/i,
  ].some((pattern) => pattern.test(text));
}

function isPaymentQrRequestText(value) {
  const text = normalizeText(value);

  return [
    /คิว\s*อาร์/i,
    /คิวอาร์/i,
    /qr/i,
    /qrcode/i,
    /qr\s*code/i,
    /โค้ด\s*จ่าย/i,
    /โค้ด\s*ชำระ/i,
    /ลิงก์\s*จ่าย/i,
    /ลิงค์\s*จ่าย/i,
    /จ่าย\s*เงิน/i,
    /ชำระ\s*เงิน/i,
  ].some((pattern) => pattern.test(text));
}

function isReceiptRequestText(value) {
  const text = normalizeText(value);

  return [
    /ใบ\s*เสร็จ/i,
    /ใบเสร็จ/i,
    /หลักฐาน\s*ชำระ/i,
    /หลักฐาน\s*การ\s*ชำระ/i,
    /เอกสาร\s*ชำระ/i,
    /receipt/i,
    /invoice/i,
  ].some((pattern) => pattern.test(text));
}

function getPaymentIntentFromText(value) {
  if (isPaymentQrRequestText(value)) {
    return "payment_qr";
  }

  if (isReceiptRequestText(value)) {
    return "receipt";
  }

  if (isBalanceInquiryText(value)) {
    return "balance";
  }

  return "";
}

function shouldTreatImageAsPaymentSlipFromContext(lineUserId, classification) {
  const recentIntent = getRecentPaymentIntent(lineUserId);

  if (!recentIntent || classification?.type === "payment_slip") {
    return false;
  }

  return Number(classification?.slipScore || 0) >= 1;
}

function isImmediateCustomerText(value) {
  const text = normalizeText(value);

  return (
    text === CONTACT_AGENT_TEXT ||
    CONTACT_TOPICS.includes(text) ||
    /^\d{13}$/.test(digitsOnly(text)) ||
    isBalanceInquiryText(text) ||
    isPaymentQrRequestText(text) ||
    isReceiptRequestText(text)
  );
}

function isSoftSlipFollowupText(value) {
  const text = normalizeText(value);

  if (!text) {
    return false;
  }

  return [
    /^(ส่ง|แนบ|นี่|นี้|รูป|ภาพ|สลิป|ครับ|ค่ะ|คะ|จ้า|จ่ะ|โอเค|ok)$/i,
    /ส่ง.*(แล้ว|ให้|ไป)/i,
    /โอน.*(แล้ว|ให้|ไป|เรียบร้อย)/i,
    /ชำระ.*(แล้ว|เรียบร้อย)/i,
    /จ่าย.*(แล้ว|เรียบร้อย)/i,
    /แนบ.*(รูป|ภาพ|สลิป|หลักฐาน)/i,
    /(สลิป|หลักฐาน).*(โอน|ชำระ|จ่าย)?/i,
    /เรียบร้อย/i,
  ].some((pattern) => pattern.test(text));
}

function shouldDelayTextForPossibleImage(value) {
  const text = normalizeText(value);

  if (!text || isImmediateCustomerText(text)) {
    return false;
  }

  const compactText = text.replace(/\s+/g, "");

  return compactText.length <= 12 || isSoftSlipFollowupText(text);
}

function splitFullName(fullName) {
  const parts = normalizeText(fullName).split(/\s+/).filter(Boolean);

  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" "),
  };
}

function getRegistrationDraft(source = {}) {
  const citizenId = digitsOnly(source.citizenId);
  const phoneNumber = digitsOnly(source.phoneNumber);
  const fullName = normalizeText(source.fullName);
  const firstName = normalizeText(source.firstName);
  const lastName = normalizeText(source.lastName);
  const nameParts = fullName ? splitFullName(fullName) : { firstName, lastName };

  if (!citizenId && !phoneNumber && !fullName && !firstName && !lastName) {
    return null;
  }

  return {
    citizenId,
    firstName: nameParts.firstName,
    lastName: nameParts.lastName,
    phoneNumber,
    email: normalizeText(source.email),
  };
}

async function registerLineProfile({ lineProfile, draft }) {
  const citizenId = digitsOnly(draft?.citizenId);
  const firstName = normalizeText(draft?.firstName);
  const lastName = normalizeText(draft?.lastName);
  const phoneNumber = digitsOnly(draft?.phoneNumber);
  const email = normalizeText(draft?.email);

  if (!lineProfile) {
    throw createHttpError(400, "LINE login session is required");
  }

  if (!/^\d{13}$/.test(citizenId)) {
    throw createHttpError(400, "Citizen ID must be 13 digits");
  }

  if (!/^\d{10}$/.test(phoneNumber)) {
    throw createHttpError(400, "Phone number must be 10 digits");
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createHttpError(400, "Email is invalid");
  }

  const existingLineContact =
    await lineContactModel.findVerifiedLineContactByLineUserId(
      lineProfile.lineUserId
    );

  if (existingLineContact) {
    return {
      alreadyRegistered: true,
      customer: {
        lineUserId: lineProfile.lineUserId,
        displayName:
          existingLineContact.displayName ||
          existingLineContact.customerProfile?.firstName ||
          lineProfile.displayName,
        email: existingLineContact.customerProfile?.email || null,
        isVerified: true,
      },
      conversation: null,
    };
  }

  const customerProfile =
    await customerProfileModel.findCustomerProfileByCitizenId(citizenId);

  if (!customerProfile) {
    throw createHttpError(404, "Customer information was not found");
  }

  await lineContactModel.registerVerifiedLineContact({
    lineUserId: lineProfile.lineUserId,
    customerProfileId: customerProfile.id,
    displayName:
      [firstName, lastName].filter(Boolean).join(" ") ||
      customerProfile.fullName ||
      lineProfile.displayName,
    pictureUrl: lineProfile.pictureUrl,
    citizenIdLast4: last4(citizenId),
    phoneLast4: last4(phoneNumber),
  });

  return {
    customer: {
      lineUserId: lineProfile.lineUserId,
      displayName:
        [firstName, lastName].filter(Boolean).join(" ") ||
        customerProfile.fullName,
      email: email || customerProfile.email,
      isVerified: true,
    },
    conversation: null,
  };
}

function buildContactTopicQuickReply() {
  return {
    items: CONTACT_TOPICS.map((topic) => ({
      type: "action",
      action: {
        type: "message",
        label: topic,
        text: topic,
      },
    })),
  };
}

function buildRegisterUrl() {
  return env.publicBaseUrl
    ? `${env.publicBaseUrl}/api/line/customer/login/start`
    : "/api/line/customer/login/start";
}

async function replyWithRegisterPrompt(replyToken, messaging = lineService) {
  await messaging.replyTextMessage(
    replyToken,
    `เพื่อความปลอดภัยของข้อมูล รบกวนยืนยันตัวตนก่อนนะคะ\nกดลิงก์นี้เพื่อยืนยันตัวตน:\n${buildRegisterUrl()}`
  );
}

function buildBalanceReply(getpayData) {
  if (!getpayData?.formattedOsBalance) {
    return null;
  }

  return `ยอดค้างชำระปัจจุบันคือ ${getpayData.formattedOsBalance} บาทค่ะ`;
}

function buildSelectedBalanceReply(record) {
  const contractId = getRecordContractId(record);
  const balanceText = getRecordBalanceText(record);

  if (!balanceText) {
    return contractId
      ? `พบข้อมูลสัญญา ${contractId} แล้วค่ะ แต่ยังไม่พบข้อมูลยอดค้างชำระในระบบค่ะ`
      : "พบข้อมูลสัญญาแล้วค่ะ แต่ยังไม่พบข้อมูลยอดค้างชำระในระบบค่ะ";
  }

  return contractId
    ? `ยอดค้างชำระของสัญญา ${contractId} คือ ${balanceText} บาทค่ะ`
    : `ยอดค้างชำระปัจจุบันคือ ${balanceText} บาทค่ะ`;
}

function buildPaymentQrReply(getpayData) {
  const paymentTarget = getpayData?.paymentUrl || getpayData?.paymentQr;

  if (!paymentTarget) {
    return GETPAY_QR_MISSING_MESSAGE;
  }

  return `พบข้อมูลสำหรับชำระเงินแล้วค่ะ สามารถชำระผ่านลิงก์/คิวอาร์นี้ได้เลยค่ะ\n${paymentTarget}`;
}

function buildSelectedPaymentQrReply(record) {
  const contractId = getRecordContractId(record);
  const paymentTarget = getRecordPaymentTarget(record);

  if (!paymentTarget) {
    return GETPAY_QR_MISSING_MESSAGE;
  }

  return [
    contractId
      ? `พบข้อมูลชำระเงินของสัญญา ${contractId} แล้วค่ะ`
      : "พบข้อมูลชำระเงินแล้วค่ะ",
    "สามารถชำระผ่านลิงก์/คิวอาร์นี้ได้เลยค่ะ",
    paymentTarget,
  ].join("\n");
}

function buildPaymentQrSelectionText(records) {
  return `พบ ${records.length} สัญญาค่ะ กรุณาเลือกสัญญาที่ต้องการชำระเงินก่อนนะคะ`;
}

function buildGetpaySelectionText(records, intent) {
  if (intent === "balance") {
    return `พบ ${records.length} สัญญาค่ะ กรุณาเลือกสัญญาที่ต้องการตรวจสอบยอดก่อนนะคะ`;
  }

  return buildPaymentQrSelectionText(records);
}

function buildPaymentQrSelectionFlex(records) {
  const bubbles = records.slice(0, 10).map((record) => {
    const contractId = getRecordContractId(record) || "-";
    const productName = getRecordProductName(record);
    const balanceText = getRecordBalanceText(record);

    return {
      type: "bubble",
      size: "kilo",
      body: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "text",
            text: "เลขที่สัญญา",
            size: "sm",
            color: "#6B7280",
          },
          {
            type: "text",
            text: contractId,
            size: "xl",
            weight: "bold",
            color: "#107c7a",
            margin: "sm",
            wrap: true,
          },
          {
            type: "separator",
            margin: "lg",
          },
          {
            type: "text",
            text: `สินเชื่อ: ${productName}`,
            size: "sm",
            color: "#374151",
            margin: "lg",
            wrap: true,
          },
          ...(balanceText
            ? [
                {
                  type: "text",
                  text: `ยอดค้าง: ${balanceText} บาท`,
                  size: "sm",
                  color: "#374151",
                  margin: "sm",
                  wrap: true,
                },
              ]
            : []),
        ],
        paddingAll: "16px",
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#107c7a",
            height: "sm",
            action: {
              type: "message",
              label: "เลือกสัญญานี้",
              text: contractId,
            },
          },
        ],
        paddingAll: "12px",
      },
    };
  });

  return {
    type: "flex",
    altText: "กรุณาเลือกเลขที่สัญญาที่ต้องการชำระ",
    contents: {
      type: "carousel",
      contents: bubbles,
    },
  };
}

function buildReceiptReply(getpayData) {
  if (!getpayData?.receiptUrl) {
    return GETPAY_RECEIPT_MISSING_MESSAGE;
  }

  return `พบข้อมูลใบเสร็จแล้วค่ะ สามารถเปิดดูได้จากลิงก์นี้ค่ะ\n${getpayData.receiptUrl}`;
}

function buildVerifiedGetpayReply(messageText, getpayData) {
  if (isReceiptRequestText(messageText)) {
    return buildReceiptReply(getpayData);
  }

  if (isPaymentQrRequestText(messageText)) {
    return buildPaymentQrReply(getpayData);
  }

  if (isBalanceInquiryText(messageText)) {
    return buildBalanceReply(getpayData);
  }

  return null;
}

async function saveAndPushAiReply({
  conversation,
  lineUserId,
  body,
  models,
  messaging,
}) {
  const storedMessage = await models.messageModel.saveAiOutboundMessage({
    conversationId: conversation.id,
    body,
    sentByUserId: "AI",
    sentByUserName: "น้อง CCare",
  });

  await models.conversationModel.updateConversationLastMessageAt(
    conversation.id
  );
  if (process.env.CHAT_CENTER_ENABLED !== 'true') await messaging.pushTextMessage(lineUserId, storedMessage.body);

  return storedMessage;
}

async function saveAndPushAiMessages({
  conversation,
  lineUserId,
  body,
  messages,
  models,
  messaging,
}) {
  const storedMessage = await models.messageModel.saveAiOutboundMessage({
    conversationId: conversation.id,
    body,
    providerMessages: messages,
    sentByUserId: "AI",
    sentByUserName: "น้อง CCare",
  });

  await models.conversationModel.updateConversationLastMessageAt(
    conversation.id
  );

  if (process.env.CHAT_CENTER_ENABLED === 'true') return storedMessage;
  if (typeof messaging.pushMessages === "function") {
    await messaging.pushMessages(lineUserId, messages);
  } else {
    await messaging.pushTextMessage(lineUserId, storedMessage.body);
  }

  return storedMessage;
}

async function handleCustomerTextEvent({
  lineUserId,
  replyToken,
  lineEventId,
  lineMessageId,
  messageText,
  dependencies = {},
}) {
  const models = dependencies.models || {
    conversationModel,
    lineContactModel,
    messageModel,
  };
  const messaging = dependencies.lineService || lineService;
  const aiService = dependencies.aiConversationService || aiConversationService;
  const intentService = dependencies.customerIntentService || customerIntentService;
  const paymentLookupService = dependencies.getpayService || getpayService;
  const logger = dependencies.logger || console;
  const trimmedMessage = normalizeText(messageText);

  const isDuplicate = await models.messageModel.checkDuplicateLineEvent({
    lineEventId,
    lineMessageId,
  });

  if (isDuplicate) {
    return {
      duplicate: true,
    };
  }

  const lineContact = await models.lineContactModel.findOrCreateLineContact(lineUserId);
  const pendingPaymentQrSelection = findPendingPaymentQrRecord(
    lineUserId,
    trimmedMessage
  );

  if (pendingPaymentQrSelection) {
    const conversation = await models.conversationModel.findOrCreateOpenConversation(
      lineContact.id,
      {
        topic: "ข้อมูลทั่วไป",
      }
    );
    const savedMessage = await models.messageModel.saveInboundMessageIfNew({
      conversationId: conversation.id,
      body: trimmedMessage,
      lineEventId,
      lineMessageId,
    });

    if (!savedMessage.created) {
      return {
        duplicate: true,
      };
    }

    await models.conversationModel.updateConversationLastMessageAt(
      conversation.id
    );
    clearPendingPaymentQrSelection(lineUserId);
    markRecentPaymentIntent(lineUserId, pendingPaymentQrSelection.intent);

    const selectedReply =
      pendingPaymentQrSelection.intent === "balance"
        ? buildSelectedBalanceReply(pendingPaymentQrSelection.record)
        : buildSelectedPaymentQrReply(pendingPaymentQrSelection.record);

    const storedMessage = await saveAndPushAiReply({
      conversation,
      lineUserId,
      body: selectedReply,
      models,
      messaging,
    });

    return {
      conversation,
      replied: true,
      message: storedMessage,
      template:
        pendingPaymentQrSelection.intent === "balance"
          ? "balance_selected_contract"
          : "payment_qr_selected_contract",
    };
  }

  if (trimmedMessage === CONTACT_AGENT_TEXT) {
    if (!lineContact.isVerified) {
      await replyWithRegisterPrompt(replyToken, messaging);
      return {
        registrationRequired: true,
      };
    }

    const conversation = await models.conversationModel.findOrCreateOpenConversation(
      lineContact.id,
      {
        conversationMode: "HUMAN",
      }
    );
    const savedMessage = await models.messageModel.saveInboundMessageIfNew({
      conversationId: conversation.id,
      body: trimmedMessage,
      lineEventId,
      lineMessageId,
    });

    if (!savedMessage.created) {
      return {
        duplicate: true,
      };
    }

    await models.conversationModel.updateConversationLastMessageAt(conversation.id);
    await messaging.replyTextMessage(
      replyToken,
      "กรุณาเลือกหัวข้อที่ต้องการติดต่อเจ้าหน้าที่",
      buildContactTopicQuickReply()
    );
    return {
      conversation,
      handedOff: true,
    };
  }

  if (CONTACT_TOPICS.includes(trimmedMessage)) {
    if (!lineContact.isVerified) {
      await replyWithRegisterPrompt(replyToken, messaging);
      return {
        registrationRequired: true,
      };
    }

    const conversation = await models.conversationModel.findOrCreateOpenConversation(
      lineContact.id,
      {
        topic: trimmedMessage,
        conversationMode: "HUMAN",
      }
    );

    const savedMessage = await models.messageModel.saveInboundMessageIfNew({
      conversationId: conversation.id,
      body: `ลูกค้าเลือกหัวข้อ: ${trimmedMessage}`,
      lineEventId,
      lineMessageId,
    });

    if (!savedMessage.created) {
      return {
        duplicate: true,
      };
    }

    await models.conversationModel.updateConversationLastMessageAt(conversation.id);

    await messaging.replyTextMessage(
      replyToken,
      `รับเรื่องเรียบร้อยแล้ว\nเลขเคส: ${conversation.caseNumber}\nหัวข้อ: ${trimmedMessage}\n\nกรุณารอสักครู่ เจ้าหน้าที่กำลังตรวจสอบคิวของคุณ`
    );
    return {
      conversation,
      handedOff: true,
    };
  }

  const conversation = await models.conversationModel.findOrCreateOpenConversation(
    lineContact.id,
    {
      topic: "ข้อมูลทั่วไป",
    }
  );

  const savedMessage = await models.messageModel.saveInboundMessageIfNew({
    conversationId: conversation.id,
    body: trimmedMessage,
    lineEventId,
    lineMessageId,
  });

  if (!savedMessage.created) {
    return {
      duplicate: true,
    };
  }

  await models.conversationModel.updateConversationLastMessageAt(conversation.id);
  markRecentPaymentIntent(lineUserId, getPaymentIntentFromText(trimmedMessage));
  await startLineLoadingAnimation({ lineUserId, messaging, logger });

  const needsVerification = await intentService.requiresVerification({
    messageText: trimmedMessage,
  });

  if (!lineContact.isVerified) {
    if (needsVerification) {
      await replyWithRegisterPrompt(replyToken, messaging);
      return {
        conversation,
        registrationRequired: true,
        reason: "customer intent requires verification",
      };
    }
  }

  let verifiedApiData = null;

  if (lineContact.isVerified && needsVerification) {
    const citizenId = lineContact.customerProfile?.citizenId;

    if (!citizenId) {
      const storedMessage = await saveAndPushAiReply({
        conversation,
        lineUserId,
        body: GETPAY_NOT_FOUND_MESSAGE,
        models,
        messaging,
      });

      return {
        replied: true,
        message: storedMessage,
        template: "getpay_no_customer_profile",
      };
    }

    try {
      verifiedApiData = await paymentLookupService.fetchGetpayByCitizenId(
        citizenId
      );
    } catch (error) {
      logger.error?.("Getpay API failed", {
        lineContactId: lineContact.id?.toString?.() || lineContact.id,
        error: error.message,
        statusCode: error.getpayStatusCode || error.statusCode || null,
      });

      const storedMessage = await saveAndPushAiReply({
        conversation,
        lineUserId,
        body: GETPAY_UNAVAILABLE_MESSAGE,
        models,
        messaging,
      });

      return {
        replied: true,
        message: storedMessage,
        template: "getpay_unavailable",
      };
    }

    if (!verifiedApiData?.found) {
      const storedMessage = await saveAndPushAiReply({
        conversation,
        lineUserId,
        body: GETPAY_NOT_FOUND_MESSAGE,
        models,
        messaging,
      });

      return {
        replied: true,
        message: storedMessage,
        template: "getpay_not_found",
      };
    }

    const selectionIntent = isPaymentQrRequestText(trimmedMessage)
      ? "payment_qr"
      : isBalanceInquiryText(trimmedMessage)
        ? "balance"
        : "";

    if (
      selectionIntent &&
      Array.isArray(verifiedApiData.records) &&
      verifiedApiData.records.length > 1
    ) {
      const selectionText = buildGetpaySelectionText(
        verifiedApiData.records,
        selectionIntent
      );
      setPendingPaymentQrSelection(lineUserId, {
        records: verifiedApiData.records,
        citizenId,
        intent: selectionIntent,
      });

      const storedMessage = await saveAndPushAiMessages({
        conversation,
        lineUserId,
        body: selectionText,
        models,
        messaging,
        messages: [
          {
            type: "text",
            text: selectionText,
          },
          buildPaymentQrSelectionFlex(verifiedApiData.records),
        ],
      });

      return {
        replied: true,
        message: storedMessage,
        template:
          selectionIntent === "balance"
            ? "balance_contract_selection"
            : "payment_qr_contract_selection",
      };
    }

    const directGetpayReply = buildVerifiedGetpayReply(
      trimmedMessage,
      verifiedApiData
    );

    if (directGetpayReply) {
      const storedMessage = await saveAndPushAiReply({
        conversation,
        lineUserId,
        body: directGetpayReply,
        models,
        messaging,
      });

      return {
        replied: true,
        message: storedMessage,
        template: "getpay_direct_reply",
      };
    }
  }

  return aiService.processAiResponse({
    conversation,
    lineUserId,
    lineContact,
    messageText: trimmedMessage,
    verifiedApiData,
  });
}

async function handleCustomerImageEvent({
  lineUserId,
  replyToken,
  lineEventId,
  lineMessageId,
  dependencies = {},
}) {
  const models = dependencies.models || {
    conversationModel,
    lineContactModel,
    messageModel,
  };
  const messaging = dependencies.lineService || lineService;
  const imageClassifier =
    dependencies.slipDetectorService || slipDetectorService;
  const logger = dependencies.logger || console;

  const isDuplicate = await models.messageModel.checkDuplicateLineEvent({
    lineEventId,
    lineMessageId,
  });

  if (isDuplicate) {
    return {
      duplicate: true,
    };
  }

  if (shouldDebounceImageReply(lineUserId)) {
    logger.info?.("LINE image reply skipped by debounce", {
      lineUserId,
      lineEventId,
      lineMessageId,
    });

    return {
      debounced: true,
    };
  }

  const lineContact = await models.lineContactModel.findOrCreateLineContact(
    lineUserId
  );

  const conversation = await models.conversationModel.findOrCreateOpenConversation(
    lineContact.id,
    {
      topic: "ข้อมูลทั่วไป",
    }
  );

  const savedMessage = await models.messageModel.saveInboundMessageIfNew({
    conversationId: conversation.id,
    body: "[รูปภาพ] ลูกค้าส่งรูปภาพ",
    lineEventId,
    lineMessageId,
  });

  if (!savedMessage.created) {
    return {
      duplicate: true,
    };
  }

  let classification = {
    type: "unknown_image",
    confidence: "low",
    slipScore: 0,
    text: "",
  };
  const classificationStartedAt = Date.now();
  await startLineLoadingAnimation({ lineUserId, messaging, logger });

  try {
    const content = await messaging.getMessageContent(lineMessageId);
    classification = await imageClassifier.classifyImageBuffer(content.buffer, {
      contentType: content.contentType,
    });
  } catch (error) {
    logger.warn?.("LINE image OCR/classification failed", {
      lineEventId,
      lineMessageId,
      error: error.message,
    });
  }

  if (shouldTreatImageAsPaymentSlipFromContext(lineUserId, classification)) {
    classification = {
      ...classification,
      type: "payment_slip",
      confidence:
        classification.confidence === "high" ? "high" : "contextual",
      detector: classification.detector
        ? `${classification.detector}+context`
        : "context",
    };
  }

  logger.info?.("LINE image classification completed", {
    lineEventId,
    lineMessageId,
    imageType: classification.type,
    detector: classification.detector || null,
    confidence: classification.confidence,
    durationMs: Date.now() - classificationStartedAt,
  });

  const replyText =
    classification.type === "payment_slip"
      ? PAYMENT_SLIP_RECEIVED_MESSAGE
      : UNKNOWN_IMAGE_RECEIVED_MESSAGE;

  const storedReply = await models.messageModel.saveAiOutboundMessage({
    conversationId: conversation.id,
    body: replyText,
    sentByUserId: "AI",
    sentByUserName: "น้อง CCare",
  });

  await models.conversationModel.updateConversationLastMessageAt(
    conversation.id
  );
  await messaging.pushTextMessage(lineUserId, storedReply.body);

  return {
    conversation,
    imageType: classification.type,
    imageConfidence: classification.confidence,
    imageDetector: classification.detector || null,
    replied: true,
    message: storedReply,
  };
}

function runCustomerTextHandler({
  lineUserId,
  replyToken,
  lineEventId,
  lineMessageId,
  messageText,
  handleTextEvent = handleCustomerTextEvent,
}) {
  return handleTextEvent({
    lineUserId,
    replyToken,
    lineEventId,
    lineMessageId,
    messageText,
  });
}

function combineTextChunks(chunks) {
  return chunks
    .map((chunk) => normalizeText(chunk.messageText))
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_TEXT_BURST_CHARS);
}

function normalizeTextChunks(chunks) {
  const normalizedChunks = chunks
    .map((chunk) => ({
      ...chunk,
      messageText: normalizeText(chunk.messageText),
    }))
    .filter((chunk) => chunk.messageText)
    .slice(-MAX_TEXT_BURST_MESSAGES);

  while (
    normalizedChunks.length > 1 &&
    combineTextChunks(normalizedChunks).length > MAX_TEXT_BURST_CHARS
  ) {
    normalizedChunks.shift();
  }

  return normalizedChunks;
}

function shouldBypassTextBurstResponse(value) {
  const text = normalizeText(value);

  return text === CONTACT_AGENT_TEXT || CONTACT_TOPICS.includes(text);
}

function cancelPendingTextResponse(lineUserId, logger = console) {
  const pending = pendingTextResponses.get(lineUserId);

  if (!pending) {
    return false;
  }

  clearTimeout(pending.timer);
  pendingTextResponses.delete(lineUserId);
  logger.info?.("Pending LINE text response canceled because image arrived", {
    lineUserId,
    lineEventId: pending.lineEventId,
    lineMessageId: pending.lineMessageId,
    chunkCount: pending.chunks?.length || 1,
  });

  return true;
}

function schedulePendingTextResponse({
  lineUserId,
  replyToken,
  lineEventId,
  lineMessageId,
  messageText,
  handleTextEvent = handleCustomerTextEvent,
  delayMs = TEXT_IMAGE_WAIT_MS,
  logger = console,
}) {
  const existingPending = pendingTextResponses.get(lineUserId);

  if (existingPending) {
    clearTimeout(existingPending.timer);
  }

  const chunks = normalizeTextChunks([
    ...(existingPending?.chunks || []),
    {
      replyToken,
      lineEventId,
      lineMessageId,
      messageText,
    },
  ]);
  const latestChunk = chunks[chunks.length - 1];
  const combinedMessageText = combineTextChunks(chunks);
  const effectiveDelayMs = Math.max(delayMs, existingPending?.delayMs || 0);

  const timer = setTimeout(() => {
    pendingTextResponses.delete(lineUserId);

    if (
      hasRecentPaymentSlipReply(lineUserId) &&
      chunks.every((chunk) => isSoftSlipFollowupText(chunk.messageText))
    ) {
      logger.info?.("Delayed LINE text response skipped after slip reply", {
        lineUserId,
        lineEventId: latestChunk.lineEventId,
        lineMessageId: latestChunk.lineMessageId,
        chunkCount: chunks.length,
      });
      return;
    }

    runCustomerTextHandler({
      lineUserId,
      replyToken: latestChunk.replyToken,
      lineEventId: latestChunk.lineEventId,
      lineMessageId: latestChunk.lineMessageId,
      messageText: combinedMessageText,
      handleTextEvent,
    }).catch((error) => {
      logger.error?.("Failed to process delayed LINE text webhook event", {
        lineEventId: latestChunk.lineEventId,
        lineMessageId: latestChunk.lineMessageId,
        error: error.message,
      });
    });
  }, effectiveDelayMs);

  pendingTextResponses.set(lineUserId, {
    timer,
    replyToken: latestChunk.replyToken,
    lineEventId: latestChunk.lineEventId,
    lineMessageId: latestChunk.lineMessageId,
    chunks,
    delayMs: effectiveDelayMs,
  });

  logger.info?.("LINE text response delayed for debounce window", {
    lineUserId,
    lineEventId: latestChunk.lineEventId,
    lineMessageId: latestChunk.lineMessageId,
    delayMs: effectiveDelayMs,
    chunkCount: chunks.length,
  });

  return {
    delayed: true,
    chunkCount: chunks.length,
  };
}

function processWebhookEvents(events, options = {}) {
  const logger = options.logger || console;
  const handleTextEvent = options.handleCustomerTextEvent || handleCustomerTextEvent;
  const handleImageEvent = options.handleCustomerImageEvent || handleCustomerImageEvent;
  const textImageWaitMs =
    typeof options.textImageWaitMs === "number"
      ? options.textImageWaitMs
      : TEXT_IMAGE_WAIT_MS;
  const textBurstWaitMs =
    typeof options.textBurstWaitMs === "number"
      ? options.textBurstWaitMs
      : TEXT_BURST_WAIT_MS;

  for (const event of events) {
    const messageId = event.message && event.message.id ? event.message.id : "none";
    logger.info?.("LINE webhook event", {
      type: event.type,
      messageType: event.message?.type || null,
      messageId,
    });

    if (
      event.type !== "message" ||
      !["text", "image"].includes(event.message?.type)
    ) {
      continue;
    }

    const lineUserId = event.source?.userId;
    const replyToken = event.replyToken || null;
    const lineEventId = event.webhookEventId || null;
    const lineMessageId = event.message.id || null;

    if (!lineUserId) {
      continue;
    }

    if (event.message.type === "image") {
      cancelPendingTextResponse(lineUserId, logger);

      handleImageEvent({
        lineUserId,
        replyToken,
        lineEventId,
        lineMessageId,
      })
        .then((result) => {
          if (result?.imageType === "payment_slip") {
            markRecentPaymentSlipReply(lineUserId);
          }
        })
        .catch((error) => {
          logger.error?.("Failed to process LINE image webhook event", {
            lineEventId,
            lineMessageId,
            error: error.message,
          });
        });
      continue;
    }

    const messageText = event.message.text;

    if (!messageText) {
      continue;
    }

    markRecentPaymentIntent(lineUserId, getPaymentIntentFromText(messageText));

    if (
      hasRecentPaymentSlipReply(lineUserId) &&
      isSoftSlipFollowupText(messageText)
    ) {
      logger.info?.("LINE text response skipped after recent slip reply", {
        lineUserId,
        lineEventId,
        lineMessageId,
      });
      continue;
    }

    if (shouldDelayTextForPossibleImage(messageText)) {
      schedulePendingTextResponse({
        lineUserId,
        replyToken,
        lineEventId,
        lineMessageId,
        messageText,
        handleTextEvent,
        delayMs: textImageWaitMs,
        logger,
      });
      continue;
    }

    if (!shouldBypassTextBurstResponse(messageText)) {
      schedulePendingTextResponse({
        lineUserId,
        replyToken,
        lineEventId,
        lineMessageId,
        messageText,
        handleTextEvent,
        delayMs: textBurstWaitMs,
        logger,
      });
      continue;
    }

    runCustomerTextHandler({
      lineUserId,
      replyToken,
      lineEventId,
      lineMessageId,
      messageText,
      handleTextEvent,
    }).catch((error) => {
      logger.error?.("Failed to process LINE webhook event", {
          lineEventId,
          lineMessageId,
          error: error.message,
        });
      });
  }
}

async function handleWebhook(req, res, next) {
  try {
    const signature = req.get("x-line-signature");
    const isValidSignature = lineService.verifyWebhookSignature(req.body, signature);

    if (!isValidSignature) {
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    const payload = JSON.parse(req.body.toString("utf8"));
    const events = Array.isArray(payload.events) ? payload.events : [];

    res.status(200).json({ ok: true });
    setImmediate(() => processWebhookEvents(events));
    return undefined;
  } catch (error) {
    return next(error);
  }
}

async function registerCustomer(req, res, next) {
  try {
    const idToken = typeof req.body?.idToken === "string" ? req.body.idToken : "";
    const lineLoginSessionId =
      typeof req.body?.lineLoginSessionId === "string"
        ? req.body.lineLoginSessionId
        : "";
    const draft = getRegistrationDraft(req.body);

    let lineProfile = null;

    if (lineLoginSessionId) {
      const session = lineLoginSessionStore.getLineLoginSession(lineLoginSessionId);
      lineProfile = session?.profile;
    }

    if (!lineProfile && idToken) {
      lineProfile = await lineService.verifyLineIdToken(idToken);
    }

    const result = await registerLineProfile({ lineProfile, draft });

    return res.status(result.alreadyRegistered ? 200 : 201).json(result);
  } catch (error) {
    return next(error);
  }
}

async function startLineCustomerLogin(req, res, next) {
  try {
    const registrationDraft = getRegistrationDraft(req.query);
    const loginState = lineLoginSessionStore.createLoginState({
      registrationDraft,
    });
    const authorizeUrl = lineService.createLineLoginAuthorizeUrl(loginState);

    return res.redirect(authorizeUrl);
  } catch (error) {
    return next(error);
  }
}

async function handleLineCustomerLoginCallback(req, res, next) {
  try {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const errorCode = typeof req.query.error === "string" ? req.query.error : "";

    if (errorCode) {
      const message = encodeURIComponent("LINE Login was cancelled or failed");
      return res.redirect(`${env.publicBaseUrl}/line/register?error=${message}`);
    }

    if (!code || !state) {
      throw createHttpError(400, "LINE Login callback is invalid");
    }

    const loginState = lineLoginSessionStore.consumeLoginState(state);

    if (!loginState) {
      throw createHttpError(401, "LINE Login state is invalid or expired");
    }

    const tokenResponse = await lineService.exchangeLineLoginCode(code);
    const lineProfile = await lineService.verifyLineIdToken(
      tokenResponse.id_token,
      loginState.nonce
    );
    let registrationResult = null;

    if (loginState.registrationDraft) {
      try {
        registrationResult = await registerLineProfile({
          lineProfile,
          draft: loginState.registrationDraft,
        });
      } catch (registerError) {
        const message = encodeURIComponent(registerError.message || "LINE registration failed");
        return res.redirect(`${env.publicBaseUrl}/line/register?error=${message}`);
      }
    }

    const lineLoginSessionId =
      lineLoginSessionStore.createLineLoginSession(lineProfile, {
        registrationResult,
      });

    return res.redirect(
      `${env.publicBaseUrl}/line/register?lineLoginSession=${encodeURIComponent(
        lineLoginSessionId
      )}`
    );
  } catch (error) {
    if (env.publicBaseUrl) {
      const message = encodeURIComponent(
        `LINE Login callback failed: ${error.message || "Please check LINE Login channel secret and callback URL."}`
      );
      return res.redirect(`${env.publicBaseUrl}/line/register?error=${message}`);
    }

    return next(error);
  }
}

async function getLineCustomerLoginSession(req, res, next) {
  try {
    const sessionId =
      typeof req.params.sessionId === "string" ? req.params.sessionId : "";
    const lineProfile = lineLoginSessionStore.getLineLoginSession(sessionId);

    if (!lineProfile?.profile) {
      throw createHttpError(401, "LINE Login session is invalid or expired");
    }

    return res.status(200).json({
      lineProfile: lineProfile.profile,
      registrationResult: lineProfile.registrationResult,
    });
  } catch (error) {
    return next(error);
  }
}

async function getWebhookConfig(req, res, next) {
  try {
    return res.status(200).json({
      publicBaseUrl: env.publicBaseUrl,
      webhookPath: env.lineWebhookPath,
      webhookUrl: env.publicWebhookUrl,
    });
  } catch (error) {
    return next(error);
  }
}

async function getConversations(req, res, next) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : undefined;
    const assigned = typeof req.query.assigned === "string" ? req.query.assigned : undefined;

    if (status && !["OPEN", "CLOSED"].includes(status)) {
      throw createHttpError(400, "status must be OPEN or CLOSED");
    }

    if (assigned && !["me", "unassigned"].includes(assigned)) {
      throw createHttpError(400, "assigned must be me or unassigned");
    }

    return res.status(200).json({
      conversations: await conversationModel.findConversations({
        user: req.user,
        status,
        assigned,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function getDashboard(req, res, next) {
  try {
    return res.status(200).json(
      await conversationModel.getDashboardWork({
        user: req.user,
      })
    );
  } catch (error) {
    return next(error);
  }
}

async function getLineCustomersForHead(req, res, next) {
  try {
    return res.status(200).json({
      customers: await lineContactModel.findLineCustomersForHead(),
    });
  } catch (error) {
    return next(error);
  }
}

async function searchCustomers(req, res, next) {
  try {
    return res.status(200).json({
      customers: await customerSearchModel.searchCustomerProfiles({
        query: req.query.query,
        citizenId: req.query.citizenId,
        contractNumber: req.query.contractNumber,
        firstName: req.query.firstName,
        lastName: req.query.lastName,
        phoneNumber: req.query.phoneNumber,
        vehicleRegistration: req.query.vehicleRegistration,
      }),
      unsupportedFilters: [],
    });
  } catch (error) {
    return next(error);
  }
}

async function getConversationMessages(req, res, next) {
  try {
    const { lineUserId } = req.params;
    const conversationId = typeof req.query.conversationId === "string" ? req.query.conversationId : "";
    let conversation = null;

    if (conversationId) {
      let parsedConversationId;

      try {
        parsedConversationId = BigInt(conversationId);
      } catch (_error) {
        throw createHttpError(400, "conversationId is invalid");
      }

      conversation = await conversationModel.findConversationById(parsedConversationId);

      if (conversation && conversation.lineContact.lineUserId !== lineUserId) {
        throw createHttpError(404, "Conversation not found");
      }
    } else {
      conversation = await conversationModel.findLatestConversationByLineUserId(
        lineUserId
      );
    }

    if (!conversation) {
      throw createHttpError(404, "Conversation not found");
    }

    if (!canAccessConversation(req.user, conversation)) {
      throw createHttpError(403, "You do not have access to this conversation");
    }

    return res.status(200).json({
      messages: conversationId
        ? await messageModel.findMessagesByConversationId(conversation.id)
        : await messageModel.findMessagesByLineUserId(lineUserId),
    });
  } catch (error) {
    return next(error);
  }
}

async function assignConversation(req, res, next) {
  try {
    const { lineUserId } = req.params;
    await scheduleService.updateAvailability({
      employeeIdentifier: req.user.id,
      status: "AVAILABLE",
    });

    const conversation = await conversationModel.findOpenConversationByLineUserId(
      lineUserId
    );

    if (!conversation) {
      throw createHttpError(404, "Open conversation not found");
    }

    if (
      conversation.assignedUserId &&
      conversation.assignedUserId !== req.user.id
    ) {
      throw createHttpError(409, "Conversation is already assigned");
    }

    const assignedConversation = await conversationModel.assignOpenConversationToUser(
      lineUserId,
      req.user
    );
    await require('../services/chat-center.service').syncLineCase(assignedConversation);

    const agentName = req.user.displayName || req.user.username || "เจ้าหน้าที่";
    await lineService.pushTextMessage(
      lineUserId,
      `เจ้าหน้าที่ ${agentName} พร้อมให้บริการแล้ว\nสามารถพิมพ์รายละเอียดเพิ่มเติมได้เลย`
    );

    return res.status(200).json({
      conversation: assignedConversation,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateConversationStatus(req, res, next) {
  try {
    const { lineUserId } = req.params;
    const status = typeof req.body?.status === "string" ? req.body.status.toUpperCase() : "";

    if (!["OPEN", "CLOSED"].includes(status)) {
      throw createHttpError(400, "status must be OPEN or CLOSED");
    }

    const conversation = await conversationModel.findLatestConversationByLineUserId(
      lineUserId
    );

    if (!conversation) {
      throw createHttpError(404, "Conversation not found");
    }

    if (!canModifyConversation(req.user, conversation)) {
      throw createHttpError(403, "You cannot update this conversation");
    }

    const updatedConversation = await conversationModel.updateConversationStatusByLineUserId(
      lineUserId,
      status
    );
    await require('../services/chat-center.service').syncLineCase(updatedConversation);

    if (status === "CLOSED") {
      try {
        await pushSatisfactionRequest(lineUserId, updatedConversation);
      } catch (pushError) {
        console.warn("Failed to push LINE satisfaction request", pushError);
      }
    }

    return res.status(200).json({
      conversation: updatedConversation,
    });
  } catch (error) {
    return next(error);
  }
}

async function transferConversationToCollector(req, res, next) {
  try {
    const { lineUserId } = req.params;
    const collectorUserId = typeof req.body?.collectorUserId === "string"
      ? req.body.collectorUserId.trim()
      : "";
    const collectorUserName = typeof req.body?.collectorUserName === "string"
      ? req.body.collectorUserName.trim()
      : "";
    const collectorNote = typeof req.body?.collectorNote === "string"
      ? req.body.collectorNote.trim()
      : "";

    if (!collectorUserId) {
      throw createHttpError(400, "collectorUserId is required");
    }

    const conversation = await conversationModel.findOpenConversationByLineUserId(
      lineUserId
    );

    if (!conversation) {
      throw createHttpError(404, "Open conversation not found");
    }

    if (!canModifyConversation(req.user, conversation)) {
      throw createHttpError(403, "You cannot transfer this conversation");
    }

    const updatedConversation =
      await conversationModel.transferOpenConversationToCollector({
        lineUserId,
        collectorUserId,
        collectorUserName,
        collectorNote,
      });

    return res.status(200).json({
      conversation: updatedConversation,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateConversationMode(req, res, next) {
  try {
    const { lineUserId } = req.params;
    const conversationMode = conversationModel.normalizeConversationMode(
      req.body?.conversationMode
    );

    if (!conversationMode) {
      throw createHttpError(400, "conversationMode must be AI or HUMAN");
    }

    const conversation = await conversationModel.findLatestConversationByLineUserId(
      lineUserId
    );

    if (!conversation) {
      throw createHttpError(404, "Conversation not found");
    }

    if (!canModifyConversation(req.user, conversation)) {
      throw createHttpError(403, "You cannot update this conversation");
    }

    const updatedConversation = await conversationModel.updateConversationModeByLineUserId(
      lineUserId,
      conversationMode
    );
    await require('../services/chat-center.service').syncLineCase(updatedConversation);

    return res.status(200).json({
      conversation: updatedConversation,
    });
  } catch (error) {
    return next(error);
  }
}

async function sendConversationMessage(req, res, next) {
  try {
    const { lineUserId } = req.params;
    const messageText = typeof req.body?.message === "string" ? req.body.message.trim() : "";

    if (!messageText) {
      throw createHttpError(400, "message is required");
    }

    const lineContact = await lineContactModel.findLineContactByLineUserId(lineUserId);

    if (!lineContact) {
      throw createHttpError(404, "LINE contact not found");
    }

    const conversation = await conversationModel.findOpenConversationByLineUserId(
      lineUserId
    );

    if (!conversation) {
      throw createHttpError(404, "Open conversation not found");
    }

    if (!canModifyConversation(req.user, conversation)) {
      throw createHttpError(403, "You cannot reply to this conversation");
    }

    if (process.env.CHAT_CENTER_ENABLED !== 'true') await lineService.pushTextMessage(lineUserId, messageText);

    const storedMessage = await messageModel.saveOutboundMessage({
      conversationId: conversation.id,
      body: messageText,
      sentByUserId: req.user.id,
      sentByUserName: req.user.displayName || req.user.username,
      clientMessageId: req.body.clientMessageId,
    });
    await conversationModel.updateConversationLastMessageAt(conversation.id);

    return res.status(201).json({
      message: storedMessage,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  assignConversation,
  getConversationMessages,
  getConversations,
  getDashboard,
  getLineCustomerLoginSession,
  getLineCustomersForHead,
  getWebhookConfig,
  handleCustomerImageEvent,
  handleCustomerTextEvent,
  handleLineCustomerLoginCallback,
  handleWebhook,
  processWebhookEvents,
  registerCustomer,
  searchCustomers,
  sendConversationMessage,
  startLineCustomerLogin,
  transferConversationToCollector,
  updateConversationMode,
  updateConversationStatus,
};
