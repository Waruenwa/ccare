const path = require("path");
const crypto = require("crypto");
const { createRequire } = require("module");

const serverRequire = createRequire(
  path.join(__dirname, "..", "..", "server", "package.json")
);

const express = serverRequire("express");
const cors = serverRequire("cors");
const QRCode = require("qrcode");
const sharp = require("sharp");

loadEnvironment();

const env = require("./config/env");
const { connectMongo, disconnectMongo } = require("./config/mongo");
const internalLineApi = require("./services/internal-line-api.service");
const publicLineCustomerService = require("./services/public-line-customer.service");
const getpayService = require("./services/getpay.service");
const aiConversationService = require("./services/ai-conversation.service");
const customerIntentService = require("./services/customer-intent.service");
const lineService = require("./services/line.service");
const paymentReminderService = require("./services/payment-reminder.service");
const promotionService = require("./services/promotion.service");
const chatCenter = require('./services/chat-center.service');
const lineLoginSessionStore = require("../../server/store/line-login-session.store");

const app = express();
const publicFrontendUrl = (
  process.env.PUBLIC_FRONTEND_URL ||
  env.publicBaseUrl ||
  ""
).replace(/\/$/, "");
const PAYMENT_QR_SELECTION_TTL_MS = 15 * 60 * 1000;
const AI_RESPONSE_DEBOUNCE_MS = Number(process.env.AI_RESPONSE_DEBOUNCE_MS || 1800);
const pendingPaymentQrSelections = new Map();
const activeAiResponses = new Set();
const pendingAiResponses = new Map();
const PAYMENT_SLIP_RECEIVED_MESSAGE =
  "ขอบคุณค่ะ ระบบได้รับหลักฐานการชำระเงินแล้ว ยอดชำระจะมีผลภายใน 2 วันทำการ";
const PAYMENT_ARRANGEMENT_REPLY =
  "เรื่องขอปรับยอดผ่อนหรือจ่ายบางส่วน ต้องให้เจ้าหน้าที่ตรวจสอบเงื่อนไขสัญญาก่อนค่ะ หากต้องการให้เจ้าหน้าที่ดูแลต่อ กรุณากดปุ่มติดต่อเจ้าหน้าที่ได้เลยนะคะ";
const CONTACT_AGENT_TEXT = "ติดต่อเจ้าหน้าที่";
const CONTACT_AGENT_POSTBACK_ACTION = "contact_agent";
const RATE_CASE_POSTBACK_ACTION = "rate_case";
const REQUEST_PAYMENT_QR_POSTBACK_ACTION = "request_payment_qr";
const VERIFY_CUSTOMER_TEXT = "ยืนยันตัวตน";
const CONTACT_TOPICS = [
  "ข้อมูลทั่วไป",
  "ปัญหาชำระเงิน",
  "ติดตามสถานะรายการ",
  "ติดต่อเรื่องอื่น ๆ",
];
const DEFAULT_CONTACT_AGENT_TOPIC = "ติดต่อเจ้าหน้าที่";

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function requireInternalLineToken(req, _res, next) {
  const expectedToken = process.env.INTERNAL_LINE_API_TOKEN || "";
  const receivedToken = req.get("x-internal-line-token") || "";

  if (!expectedToken) {
    return next(createHttpError(503, "Internal LINE API token is not configured"));
  }

  const expectedBuffer = Buffer.from(expectedToken);
  const receivedBuffer = Buffer.from(receivedToken);

  if (
    expectedBuffer.length !== receivedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
  ) {
    return next(createHttpError(401, "Invalid internal LINE API token"));
  }

  return next();
}

function normalizeText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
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

function buildContactAgentQuickReply() {
  return {
    items: [
      {
        type: "action",
        action: {
          type: "postback",
          label: CONTACT_AGENT_TEXT,
          data: `action=${CONTACT_AGENT_POSTBACK_ACTION}`,
          displayText: CONTACT_AGENT_TEXT,
        },
      },
    ],
  };
}

function buildServiceQuickReply() {
  return {
    items: [
      {
        type: "action",
        action: {
          type: "postback",
          label: CONTACT_AGENT_TEXT,
          data: `action=${CONTACT_AGENT_POSTBACK_ACTION}`,
          displayText: CONTACT_AGENT_TEXT,
        },
      },
      {
        type: "action",
        action: {
          type: "message",
          label: "สอบถามยอดค้าง",
          text: "สอบถามยอดค้าง",
        },
      },
      {
        type: "action",
        action: {
          type: "message",
          label: "ขอ QR ชำระเงิน",
          text: "ขอ QR ชำระเงิน",
        },
      },
      {
        type: "action",
        action: {
          type: "message",
          label: "ส่งหลักฐานชำระ",
          text: "ส่งหลักฐานชำระเงิน",
        },
      },
    ],
  };
}

function buildRegisterQuickReply() {
  const registerUrl = buildRegisterUrl();

  if (!/^https?:\/\//i.test(registerUrl)) {
    return null;
  }

  return {
    items: [
      {
        type: "action",
        action: {
          type: "uri",
          label: VERIFY_CUSTOMER_TEXT,
          uri: registerUrl,
        },
      },
    ],
  };
}

function buildRegistrationRequiredReply() {
  const quickReply = buildRegisterQuickReply();
  const registerUrl = buildRegisterUrl();
  const reply = quickReply
    ? "เพื่อความปลอดภัยของข้อมูล รบกวนยืนยันตัวตนก่อนนะคะ กดปุ่มยืนยันตัวตนเพื่อกรอกข้อมูลได้เลยค่ะ"
    : `เพื่อความปลอดภัยของข้อมูล รบกวนยืนยันตัวตนก่อนนะคะ\n${registerUrl}`;

  return {
    reply,
    quickReply,
    messages: [
      {
        type: "text",
        text: reply,
        ...(quickReply ? { quickReply } : {}),
      },
    ],
    template: "registration_required",
  };
}

function buildContactAgentGuidanceReply(reasonText) {
  return {
    reply: reasonText,
    quickReply: buildContactAgentQuickReply(),
    messages: [
      {
        type: "text",
        text: reasonText,
        quickReply: buildContactAgentQuickReply(),
      },
    ],
  };
}

function shouldOfferContactAgentQuickReply(replyText) {
  const text = normalizeText(replyText);

  if (!text) {
    return false;
  }

  return [
    CONTACT_AGENT_TEXT,
    "เจ้าหน้าที่",
    "เปิดเคส",
    "ดูแลต่อ",
    "ตรวจสอบเพิ่มเติม",
    "ยังตอบกลับไม่ได้",
    "ไม่สามารถตอบ",
    "ไม่แน่ใจ",
  ].some((keyword) => text.includes(keyword));
}

function withContactAgentQuickReply(reply, template = "contact_agent_guidance") {
  return {
    ...buildContactAgentGuidanceReply(reply),
    template,
  };
}

function buildCaseCreatedReply(result, topic) {
  return `รับเรื่องเรียบร้อยแล้วค่ะ\nเลขเคส: ${result.case.caseNumber}\nหัวข้อ: ${topic}\n\nกรุณารอสักครู่ เจ้าหน้าที่กำลังตรวจสอบคิวของคุณ`;
}

function buildRegisterUrl() {
  return publicFrontendUrl
    ? `${publicFrontendUrl}/line/register`
    : "/line/register";
}

function encodeQrPayload(value) {
  return Buffer.from(String(value || ""), "utf8").toString("base64url");
}

function decodeQrPayload(value) {
  return Buffer.from(String(value || ""), "base64url").toString("utf8");
}

function escapeXml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildPaymentQrImageUrl(cardData) {
  if (!env.publicBaseUrl || !cardData?.paymentTarget) {
    return "";
  }

  return `${env.publicBaseUrl}/api/line/payment-qr/${encodeQrPayload(
    JSON.stringify(cardData)
  )}.png`;
}

function isContactAgentText(value) {
  const text = normalizeText(value);

  return text === CONTACT_AGENT_TEXT;
}

function getPostbackAction(event) {
  const data = normalizeText(event?.postback?.data);

  if (!data) {
    return "";
  }

  return new URLSearchParams(data).get("action") || "";
}

function getPostbackParam(event, name) {
  const data = normalizeText(event?.postback?.data);

  if (!data) {
    return "";
  }

  return new URLSearchParams(data).get(name) || "";
}

function getRatingLabel(rating) {
  if (rating === 3) {
    return "ดีมาก";
  }

  if (rating === 2) {
    return "พอใช้";
  }

  return "ไม่ดี";
}

async function replyWithContactAgentConfirmation(replyToken) {
  await lineService.replyTextMessage(
    replyToken,
    "รับทราบค่ะ หากต้องการให้เจ้าหน้าที่ดูแลต่อ กรุณากดปุ่มติดต่อเจ้าหน้าที่ด้านล่างเพื่อเปิดเคสค่ะ",
    buildContactAgentQuickReply()
  );
}

async function createContactAgentCaseReply({ lineUserId, replyToken }) {
  const result = await internalLineApi.createCase({
    lineUserId,
    topic: DEFAULT_CONTACT_AGENT_TOPIC,
    message: CONTACT_AGENT_TEXT,
  });

  await lineService.replyTextMessage(
    replyToken,
    buildCaseCreatedReply(result, DEFAULT_CONTACT_AGENT_TOPIC)
  );
}

async function recordSatisfactionRatingReply({ lineUserId, replyToken, event }) {
  const caseNumber = getPostbackParam(event, "caseNumber");
  const rating = Number(getPostbackParam(event, "rating"));

  if (!caseNumber || ![1, 2, 3].includes(rating)) {
    await lineService.replyTextMessage(
      replyToken,
      "ไม่สามารถบันทึกคะแนนได้ กรุณาลองใหม่อีกครั้งค่ะ"
    );
    return;
  }

  await internalLineApi.recordSatisfactionRating({
    lineUserId,
    caseNumber,
    rating,
  });

  await lineService.replyTextMessage(
    replyToken,
    `ขอบคุณสำหรับคะแนน ${rating} ดาว (${getRatingLabel(rating)}) ค่ะ\nความคิดเห็นของคุณช่วยให้เราปรับปรุงบริการให้ดีขึ้น`
  );
}

async function isHumanHandledCase(lineUserId) {
  try {
    const result = await internalLineApi.getCaseStatus({ lineUserId });
    const activeCase = result?.case;

    return Boolean(
      activeCase &&
        (activeCase.assignedUserId ||
          String(activeCase.conversationMode || "").toUpperCase() === "HUMAN")
    );
  } catch (error) {
    console.error("server_line case status lookup failed", {
      lineUserId,
      error: error.message,
      statusCode: error.statusCode || null,
    });
    return false;
  }
}

async function forwardInboundMessageToInternalCase({
  lineUserId,
  messageText,
  lineEventId,
  lineMessageId,
}) {
  try {
    await internalLineApi.saveInboundMessage({
      lineUserId,
      message: messageText,
      lineEventId,
      lineMessageId,
    });
  } catch (error) {
    console.error("server_line inbound handoff save failed", {
      lineUserId,
      error: error.message,
      statusCode: error.statusCode || null,
    });
  }
}

function isContactTopicText(value) {
  const text = normalizeText(value);

  return CONTACT_TOPICS.includes(text);
}

function isProblemInquiryText(value) {
  const text = normalizeText(value);

  return [
    /สอบถาม\s*ปัญหา/i,
    /แจ้ง\s*ปัญหา/i,
    /มี\s*ปัญหา/i,
    /ปัญหา/i,
    /ร้องเรียน/i,
    /จ่ายแล้ว/i,
    /ชำระแล้ว/i,
    /ยอด.*ไม่ถูก/i,
    /หักเงิน/i,
  ].some((pattern) => pattern.test(text));
}

function getPublicCustomerCitizenId(publicCustomer) {
  return digitsOnly(
    publicCustomer?.citizenId ||
      publicCustomer?.lookupCitizenId ||
      publicCustomer?.customer?.citizenId
  );
}

function normalizeIntentText(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/เช็ค/g, "เชค")
    .replace(/เช็ก/g, "เชค")
    .replace(/คิวอา/g, "คิวอาร์")
    .replace(/คิวอาร/g, "คิวอาร์")
    .replace(/เงืน/g, "เงิน")
    .replace(/เงิร/g, "เงิน")
    .replace(/เงอน/g, "เงิน")
    .replace(/เงน/g, "เงิน")
    .replace(/จาย/g, "จ่าย")
    .replace(/ชําระ/g, "ชำระ")
    .replace(/ชาระ/g, "ชำระ")
    .replace(/ชำะ/g, "ชำระ")
    .replace(/คิวอา/g, "คิวอาร์")
    .replace(/คิวอาร/g, "คิวอาร์")
    .replace(/qrcode/g, "qr")
    .replace(/qrcod/g, "qr");
}

function isBalanceInquiryText(value) {
  const text = normalizeIntentText(value);

  return [
    /สอบถามยอด/i,
    /เชคยอด/i,
    /ตรวจยอด/i,
    /ขอยอด/i,
    /^ยอด$/i,
    /ยอด(ค้าง|ชำระ|ต้องจ่าย|เท่าไร|เท่าไหร่|ทั้งหมด)/i,
    /ค้างชำระ/i,
    /ต้องจ่าย/i,
    /สอบถามยอด/i,
    /เช็กยอด/i,
    /เช็คยอด/i,
    /เชคยอด/i,
    /ขอยอด/i,
    /^ยอด$/i,
    /ยอด(ค้าง|ชำระ|ต้องจ่าย|เท่าไร|เท่าไหร่|ทั้งหมด)/i,
    /balance/i,
  ].some((pattern) => pattern.test(text));
}

function isPaymentQrRequestText(value) {
  const text = normalizeIntentText(value);

  if (isPaymentArrangementText(value)) {
    return false;
  }

  return [
    /คิวอาร์/i,
    /คิวอาร์/i,
    /qr/i,
    /โค้ดจ่าย/i,
    /โค้ดชำระ/i,
    /ลิงก์จ่าย/i,
    /ลิงค์จ่าย/i,
    /จ่ายเงิน/i,
    /ชำระเงิน/i,
    /โอนเงิน/i,
    /พร้อมจ่าย/i,
    /^(ขอ)?(จ่าย|ชำระ)(เงิน)?(ค่ะ|คะ|ครับ|นะคะ|นะครับ)?$/i,
    /จ่ายเลย/i,
    /ชำระเลย/i,
    /ขอชำระ/i,
    /ต้องการชำระ/i,
    /ต้องการจ่ายเงิน/i,
    /จ่ายยอด/i,
    /ชำระยอด/i,
    /โค้ดจ่าย/i,
    /โค้ดชำระ/i,
    /ลิงก์จ่าย/i,
    /ลิงค์จ่าย/i,
    /จ่ายเงิน/i,
    /ชำระเงิน/i,
    /โอนเงิน/i,
    /พร้อมจ่าย/i,
    /^(ขอ)?(จ่าย|ชำระ)(เงิน)?(ค่ะ|คะ|ครับ|นะคะ|นะครับ)?$/i,
    /จ่ายเลย/i,
    /ชำระเลย/i,
    /ขอชำระ/i,
    /ต้องการชำระ/i,
    /ต้องการจ่ายเงิน/i,
    /จ่ายยอด/i,
    /ชำระยอด/i,
    /payment/i,
    /pay/i,
  ].some((pattern) => pattern.test(text));
}

function isReceiptRequestText(value) {
  const text = normalizeIntentText(value);

  return [
    /ใบเสร็จ/i,
    /หลักฐานชำระ/i,
    /หลักฐานการชำระ/i,
    /receipt/i,
    /invoice/i,
    /ใบเสร็จ/i,
    /หลักฐานชำระ/i,
  ].some((pattern) => pattern.test(text));
}

function isPaymentArrangementText(value) {
  const text = normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/เดือนระ/g, "เดือนละ")
    .replace(/เดิอนละ/g, "เดือนละ")
    .replace(/เช็ค/g, "เชค")
    .replace(/เช็ก/g, "เชค")
    .replace(/เดือนระ/g, "เดือนละ")
    .replace(/เดิอนละ/g, "เดือนละ")
    .replace(/เงืน/g, "เงิน")
    .replace(/เงน/g, "เงิน")
    .replace(/จาย/g, "จ่าย")
    .replace(/ชาระ/g, "ชำระ");

  if (!text) {
    return false;
  }

  return [
    /ขอจ่าย.*(เดือนละ|ต่อเดือน|รายเดือน|ได้ไหม|ได้มั้ย|ไหวไหม)/i,
    /ขอชำระ.*(เดือนละ|ต่อเดือน|รายเดือน|ได้ไหม|ได้มั้ย|ไหวไหม)/i,
    /(เดือนละ|ต่อเดือน|รายเดือน).*\d+/i,
    /(ผ่อน|แบ่งจ่าย|ทยอยจ่าย|จ่ายบางส่วน|ลดงวด|ลดค่างวด|ปรับยอด|พักชำระ|ประนอมหนี้)/i,
    /จ่าย\d+.*(ได้ไหม|ได้มั้ย|ต่อเดือน|เดือนละ)/i,
    /ชำระ\d+.*(ได้ไหม|ได้มั้ย|ต่อเดือน|เดือนละ)/i,
    /ขอลด.*(ยอด|งวด|ค่างวด)/i,
    /ขอจ่าย.*(เดือนละ|ต่อเดือน|รายเดือน|ได้ไหม|ได้มั้ย|ไหวไหม)/i,
    /ขอชำระ.*(เดือนละ|ต่อเดือน|รายเดือน|ได้ไหม|ได้มั้ย|ไหวไหม)/i,
    /(เดือนละ|ต่อเดือน|รายเดือน).*\d+/i,
    /(ผ่อน|แบ่งจ่าย|ทยอยจ่าย|จ่ายบางส่วน|ลดงวด|ลดค่างวด|ปรับยอด|พักชำระ|ประนอมหนี้)/i,
    /จ่าย\d+.*(ได้ไหม|ได้มั้ย|ต่อเดือน|เดือนละ)/i,
    /ชำระ\d+.*(ได้ไหม|ได้มั้ย|ต่อเดือน|เดือนละ)/i,
    /ขอลด.*(ยอด|งวด|ค่างวด)/i,
  ].some((pattern) => pattern.test(text));
}

function getRecordField(record, fieldNames) {
  if (!record || typeof record !== "object") {
    return "";
  }

  const normalizedNames = fieldNames.map((fieldName) => fieldName.toLowerCase());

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

function getRecordLoanName(record) {
  return (
    getRecordField(record, [
      "TProductName",
      "productType",
      "ProductType",
      "loanName",
      "LoanName",
    ]) || getRecordProductName(record)
  );
}

function buildPaymentQrCardData(record, paymentTarget) {
  return {
    paymentTarget,
    contractId: getRecordContractId(record) || "-",
    companyName: getRecordProductName(record),
    productName: getRecordLoanName(record),
  };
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
    "QRCODE",
    "qrCode",
    "qr",
    "QR",
    "paymentQr",
    "PaymentQR",
    "paymentQRCode",
    "PaymentQRCode",
    "Barcode",
    "barcode",
    "BillPaymentCode",
    "billPaymentCode",
    "paymentCode",
    "PaymentCode",
  ]) || buildRecordPaymentBarcodeTarget(record);
}

function buildRecordPaymentBarcodeTarget(record) {
  const companyTaxId = getRecordField(record, [
    "CompanyTaxID",
    "companyTaxId",
    "taxId",
    "TaxID",
  ]).replace(/\D/g, "");
  const contractId = getRecordContractId(record);
  const personalId = getRecordField(record, [
    "PersonalID",
    "personalId",
    "CitizenID",
    "citizenId",
  ]).replace(/\D/g, "");

  if (!companyTaxId || !contractId || !personalId) {
    return "";
  }

  const billerId = companyTaxId.length === 13 ? `${companyTaxId}00` : companyTaxId;

  return `|${billerId}\n${contractId}\n${personalId}\n00000`;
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

function buildSelectedBalanceReply(record) {
  const contractId = getRecordContractId(record);
  const balanceText = getRecordBalanceText(record);

  if (!balanceText) {
    return contractId
      ? `พบข้อมูลสัญญา ${contractId} แล้วค่ะ แต่ยังไม่พบข้อมูลยอดชำระในระบบ`
      : "พบข้อมูลสัญญาแล้วค่ะ แต่ยังไม่พบข้อมูลยอดชำระในระบบ";
  }

  return contractId
    ? `ยอดชำระของสัญญา ${contractId} คือ ${balanceText} บาทค่ะ`
    : `ยอดชำระปัจจุบันคือ ${balanceText} บาทค่ะ`;
}

function buildSelectedPaymentQrReply(record) {
  const contractId = getRecordContractId(record);
  const paymentTarget = getRecordPaymentTarget(record);

  if (!paymentTarget) {
    return "ยังไม่พบลิงก์หรือ QR สำหรับชำระเงินในระบบค่ะ กรุณากดติดต่อเจ้าหน้าที่ให้ตรวจสอบเพิ่มเติมค่ะ";
  }

  return [
    contractId
      ? `พบข้อมูลชำระเงินของสัญญา ${contractId} แล้วค่ะ`
      : "พบข้อมูลชำระเงินแล้วค่ะ",
    "สามารถชำระผ่านลิงก์หรือ QR นี้ได้เลยค่ะ",
    paymentTarget,
  ].join("\n");
}

function buildPaymentQrLineReply(record) {
  const contractId = getRecordContractId(record);
  const paymentTarget = getRecordPaymentTarget(record);

  if (!paymentTarget) {
    const reply = "ยังไม่พบลิงก์หรือ QR สำหรับชำระเงินในระบบค่ะ กรุณากดติดต่อเจ้าหน้าที่ให้ตรวจสอบเพิ่มเติมค่ะ";

    return {
      reply,
      messages: [
        {
          type: "text",
          text: reply,
        },
      ],
    };
  }

  const qrImageUrl = buildPaymentQrImageUrl(
    buildPaymentQrCardData(record, paymentTarget)
  );
  const reply = contractId
    ? `พบข้อมูลชำระเงินของสัญญา ${contractId} แล้วค่ะ ส่ง QR Code สำหรับชำระเงินให้แล้วนะคะ`
    : "พบข้อมูลชำระเงินแล้วค่ะ ส่ง QR Code สำหรับชำระเงินให้แล้วนะคะ";

  if (!qrImageUrl) {
    return {
      reply: buildSelectedPaymentQrReply(record),
      messages: [
        {
          type: "text",
          text: buildSelectedPaymentQrReply(record),
        },
      ],
    };
  }

  return {
    reply,
    messages: [
      {
        type: "text",
        text: reply,
      },
      {
        type: "image",
        originalContentUrl: qrImageUrl,
        previewImageUrl: qrImageUrl,
      },
    ],
    paymentTarget,
    qrImageUrl,
  };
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
    altText: "กรุณาเลือกเลขที่สัญญาที่ต้องการ",
    contents: {
      type: "carousel",
      contents: bubbles,
    },
  };
}

function buildGetpayReply(messageText, getpayData) {
  if (isReceiptRequestText(messageText)) {
    if (!getpayData?.receiptUrl) {
      return "";
    }

    return `พบข้อมูลใบเสร็จแล้วค่ะ สามารถเปิดดูได้จากลิงก์นี้ค่ะ\n${getpayData.receiptUrl}`;
  }

  if (isPaymentQrRequestText(messageText)) {
    if (Array.isArray(getpayData?.records) && getpayData.records.length > 1) {
      return getpayData.records.map(buildSelectedPaymentQrReply).join("\n\n");
    }

    const paymentTarget =
      getpayData?.paymentUrl ||
      getpayData?.paymentQr ||
      (Array.isArray(getpayData?.records)
        ? getRecordPaymentTarget(getpayData.records[0])
        : "");

    return paymentTarget
      ? `พบข้อมูลสำหรับชำระเงินแล้วค่ะ สามารถชำระผ่านลิงก์หรือ QR นี้ได้เลยค่ะ\n${paymentTarget}`
      : "";
  }

  if (isBalanceInquiryText(messageText)) {
    if (Array.isArray(getpayData?.records) && getpayData.records.length > 1) {
      return getpayData.records.map(buildSelectedBalanceReply).join("\n\n");
    }

    return getpayData?.formattedOsBalance
      ? `ยอดชำระปัจจุบันคือ ${getpayData.formattedOsBalance} บาทค่ะ`
      : "";
  }

  return "";
}

function buildGetpayUnavailableReply(intent = "balance") {
  const subject =
    intent === "payment_qr"
      ? "ลิงก์หรือ QR ชำระเงิน"
      : intent === "receipt"
        ? "ข้อมูลใบเสร็จ"
        : "ข้อมูลยอดชำระ";

  const reply = `ขออภัยค่ะ ขณะนี้ยังไม่พบ${subject}ที่อัปเดตจากระบบ หรือข้อมูลอาจยังไม่สมบูรณ์\nเพื่อความถูกต้อง กรุณากดติดต่อเจ้าหน้าที่ให้ตรวจสอบเพิ่มเติมค่ะ`;

  return {
    ...buildContactAgentGuidanceReply(reply),
    template: `${intent}_getpay_unavailable`,
  };
}

function getGetpayIntent(messageText) {
  if (isPaymentQrRequestText(messageText)) {
    return "payment_qr";
  }

  if (isReceiptRequestText(messageText)) {
    return "receipt";
  }

  if (isBalanceInquiryText(messageText)) {
    return "balance";
  }

  return "";
}

async function buildReplyFromPublicCustomer({ publicCustomer, messageText }) {
  const text = normalizeText(messageText).toLowerCase();
  const contracts = publicCustomer?.contracts || [];
  const selectedContract =
    contracts.find((contract) => text.includes(String(contract.contractNumber).toLowerCase())) ||
    contracts[0] ||
    null;
  const registerUrl = buildRegisterUrl();

  if (!publicCustomer?.verified) {
    const needsVerification = await customerIntentService.requiresVerification({
      messageText,
    });

    if (needsVerification) {
      return buildRegistrationRequiredReply();
    }

    return aiConversationService.processAiResponse({
      messageText,
      publicCustomer,
      registerUrl,
    });
  }

  if (
    publicCustomer?.verified &&
    (isBalanceInquiryText(messageText) ||
      isPaymentQrRequestText(messageText) ||
      isReceiptRequestText(messageText))
  ) {
    const getpayIntent = getGetpayIntent(messageText);
    const citizenId = getPublicCustomerCitizenId(publicCustomer);

    if (citizenId) {
      try {
        const getpayData = await getpayService.fetchGetpayByCitizenId(citizenId);

        if (getpayData?.found) {
          const getpayReply = buildGetpayReply(messageText, getpayData);

          if (getpayReply) {
            return getpayReply;
          }
        }
      } catch (error) {
        console.error("server_line getpay lookup failed", {
          lineUserId: publicCustomer.lineUserId,
          error: error.message,
          statusCode: error.getpayStatusCode || error.statusCode || null,
        });
      }
    }

    return buildGetpayUnavailableReply(getpayIntent);
  }

  if (
    !isBalanceInquiryText(messageText) &&
    !isPaymentQrRequestText(messageText) &&
    !isReceiptRequestText(messageText)
  ) {
    return aiConversationService.processAiResponse({
      messageText,
      publicCustomer,
      registerUrl,
    });
  }

  if (!publicCustomer?.verified) {
    return buildRegistrationRequiredReply();
  }

  return buildGetpayUnavailableReply(getGetpayIntent(messageText) || "balance");

  if (
    ["ยอด", "ค้าง", "balance", "ต้องจ่าย"].some((keyword) =>
      text.includes(keyword)
    )
  ) {
    return selectedContract
      ? `ยอดค้างชำระของสัญญา ${selectedContract.contractNumber} คือ ${selectedContract.outstandingBalanceText || selectedContract.outstandingBalance || "-"} บาทค่ะ`
      : "ยังไม่พบข้อมูลสัญญาที่แสดงให้ลูกค้าได้ค่ะ";
  }

  if (
    ["qr", "คิวอาร์", "จ่าย", "ชำระ", "payment"].some((keyword) =>
      text.includes(keyword)
    )
  ) {
    return selectedContract?.paymentUrl
      ? `ลิงก์ชำระเงินของสัญญา ${selectedContract.contractNumber} ค่ะ\n${selectedContract.paymentUrl}`
      : "ยังไม่พบลิงก์ชำระเงินในข้อมูลที่แสดงให้ลูกค้าได้ค่ะ เจ้าหน้าที่จะช่วยตรวจสอบให้นะคะ";
  }

  if (["receipt", "invoice", "ใบเสร็จ"].some((keyword) => text.includes(keyword))) {
    return selectedContract?.receiptUrl
      ? `ลิงก์ใบเสร็จของสัญญา ${selectedContract.contractNumber} ค่ะ\n${selectedContract.receiptUrl}`
      : "ยังไม่พบลิงก์ใบเสร็จในข้อมูลที่แสดงให้ลูกค้าได้ค่ะ เจ้าหน้าที่จะช่วยตรวจสอบให้นะคะ";
  }

  return "น้อง CCare อยู่ค่ะ ยินดีช่วยดูแลค่ะ ลูกค้าต้องการให้ช่วยเรื่องใดคะ";
}

async function buildLineReplyFromPublicCustomer({
  lineUserId,
  publicCustomer,
  messageText,
}) {
  if (isPaymentArrangementText(messageText)) {
    clearPendingPaymentQrSelection(lineUserId);

    if (!publicCustomer?.verified) {
      return buildRegistrationRequiredReply();
    }

    return {
      ...buildContactAgentGuidanceReply(PAYMENT_ARRANGEMENT_REPLY),
      template: "payment_arrangement_guidance",
    };
  }

  const pendingPaymentQrSelection = findPendingPaymentQrRecord(
    lineUserId,
    messageText
  );

  if (pendingPaymentQrSelection) {
    clearPendingPaymentQrSelection(lineUserId);

    if (pendingPaymentQrSelection.intent !== "balance") {
      const paymentReply = buildPaymentQrLineReply(
        pendingPaymentQrSelection.record
      );

      return {
        ...paymentReply,
        template: "payment_qr_selected_contract",
      };
    }

    return {
      reply: buildSelectedBalanceReply(pendingPaymentQrSelection.record),
      template: "balance_selected_contract",
    };
  }

  if (
    publicCustomer?.verified &&
    (isBalanceInquiryText(messageText) || isPaymentQrRequestText(messageText))
  ) {
    const citizenId = getPublicCustomerCitizenId(publicCustomer);
    const selectionIntent = isPaymentQrRequestText(messageText)
      ? "payment_qr"
      : "balance";

    if (citizenId) {
      try {
        const getpayData = await getpayService.fetchGetpayByCitizenId(citizenId);

        if (
          getpayData?.found &&
          Array.isArray(getpayData.records) &&
          getpayData.records.length > 1
        ) {
          const selectionText = buildGetpaySelectionText(
            getpayData.records,
            selectionIntent
          );
          setPendingPaymentQrSelection(lineUserId, {
            records: getpayData.records,
            citizenId,
            intent: selectionIntent,
          });

          return {
            reply: selectionText,
            messages: [
              {
                type: "text",
                text: selectionText,
              },
              buildPaymentQrSelectionFlex(getpayData.records),
            ],
            template:
              selectionIntent === "balance"
                ? "balance_contract_selection"
              : "payment_qr_contract_selection",
          };
        }

        if (getpayData?.found && selectionIntent === "balance") {
          const balanceReply = buildGetpayReply(messageText, getpayData);

          if (balanceReply) {
            return {
              reply: balanceReply,
              template: "getpay_direct_reply",
            };
          }
        }

        if (
          getpayData?.found &&
          selectionIntent === "payment_qr" &&
          Array.isArray(getpayData.records) &&
          getpayData.records.length === 1
        ) {
          return {
            ...buildPaymentQrLineReply(getpayData.records[0]),
            template: "getpay_direct_reply",
          };
        }
      } catch (error) {
        console.error("server_line getpay lookup failed", {
          lineUserId: publicCustomer.lineUserId,
          error: error.message,
          statusCode: error.getpayStatusCode || error.statusCode || null,
        });
      }
    }

    return buildGetpayUnavailableReply(selectionIntent);
  }

  const replyResult = await buildReplyFromPublicCustomer({
    publicCustomer,
    messageText,
  });

  if (replyResult && typeof replyResult === "object") {
    return replyResult;
  }

  const reply = replyResult;

  if (shouldOfferContactAgentQuickReply(reply)) {
    return withContactAgentQuickReply(reply, "ai_contact_agent_guidance");
  }

  if (
    /ยังตอบกลับไม่ได้|ติดต่อเจ้าหน้าที่|เปิดเคส|ไม่สามารถตอบ|ไม่แน่ใจ/i.test(
      String(reply || "")
    )
  ) {
    return {
      ...buildContactAgentGuidanceReply(reply),
      template: "ai_contact_agent_guidance",
    };
  }

  return { reply, quickReply: buildServiceQuickReply() };
}

function combineCustomerMessages(chunks) {
  return chunks
    .map((chunk) => normalizeText(chunk))
    .filter(Boolean)
    .join("\n");
}

function sendLineReply({ lineUserId, replyToken, lineReply, usePush }) {
  if (lineReply.messages && typeof lineService.replyMessages === "function") {
    return usePush
      ? lineService.pushMessages(lineUserId, lineReply.messages)
      : lineService.replyMessages(replyToken, lineReply.messages);
  }

  return usePush
    ? lineService.pushTextMessage(lineUserId, lineReply.reply, lineReply.quickReply)
    : lineService.replyTextMessage(replyToken, lineReply.reply, lineReply.quickReply);
}

function scheduleQueuedAiReply({
  lineUserId,
  replyToken,
  publicCustomer,
  messageText,
}) {
  const existing = pendingAiResponses.get(lineUserId);
  const isActive = activeAiResponses.has(lineUserId);

  if (existing?.timer) {
    clearTimeout(existing.timer);
  }

  const nextPending = {
    lineUserId,
    replyToken,
    publicCustomer,
    chunks: [...(existing?.chunks || []), messageText],
    usePush: Boolean(existing?.usePush || isActive),
    busyNoticeSent: Boolean(existing?.busyNoticeSent),
    timer: null,
  };

  if (isActive && !nextPending.busyNoticeSent) {
    nextPending.busyNoticeSent = true;
    lineService
      .replyTextMessage(
        replyToken,
        "ระบบกำลังตรวจสอบข้อมูลให้อยู่ค่ะ กรุณารอสักครู่"
      )
      .catch((error) => {
        console.warn("server_line busy reply failed", {
          lineUserId,
          error: error.message,
        });
      });
  }

  lineService.displayLoadingAnimation(lineUserId, 10).catch((error) => {
    console.warn("server_line loading animation failed", {
      lineUserId,
      error: error.message,
    });
  });

  nextPending.timer = setTimeout(() => {
    flushQueuedAiReply(lineUserId).catch((error) => {
      console.error("server_line queued AI reply failed", {
        lineUserId,
        error: error.message,
        statusCode: error.statusCode || error.lineStatusCode,
        lineResponseBody: error.lineResponseBody,
      });
    });
  }, AI_RESPONSE_DEBOUNCE_MS);

  pendingAiResponses.set(lineUserId, nextPending);
}

async function flushQueuedAiReply(lineUserId) {
  if (activeAiResponses.has(lineUserId)) {
    const pending = pendingAiResponses.get(lineUserId);

    if (pending) {
      pending.timer = setTimeout(() => {
        flushQueuedAiReply(lineUserId).catch((error) => {
          console.error("server_line queued AI retry failed", {
            lineUserId,
            error: error.message,
          });
        });
      }, 800);
    }

    return;
  }

  const pending = pendingAiResponses.get(lineUserId);

  if (!pending) {
    return;
  }

  pendingAiResponses.delete(lineUserId);
  activeAiResponses.add(lineUserId);

  try {
    const messageText = combineCustomerMessages(pending.chunks);

    if (!messageText) {
      return;
    }

    lineService.displayLoadingAnimation(lineUserId, 10).catch(() => {});

    const lineReply = await buildLineReplyFromPublicCustomer({
      lineUserId,
      publicCustomer: pending.publicCustomer,
      messageText,
    });

    await sendLineReply({
      lineUserId,
      replyToken: pending.replyToken,
      lineReply,
      usePush: pending.usePush,
    });
  } finally {
    activeAiResponses.delete(lineUserId);

    if (pendingAiResponses.has(lineUserId)) {
      setTimeout(() => {
        flushQueuedAiReply(lineUserId).catch((error) => {
          console.error("server_line queued AI follow-up failed", {
            lineUserId,
            error: error.message,
          });
        });
      }, 200);
    }
  }
}

app.use(
  cors({
    origin(origin, callback) {
      const allowedOrigins = new Set(
        [env.clientOrigin, publicFrontendUrl].filter(Boolean)
      );

      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(createHttpError(403, "Origin is not allowed"));
    },
  })
);

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "server_line",
    mode: "line-mongo-public",
    port: env.port,
    publicBaseUrl: env.publicBaseUrl,
    webhookUrl: env.publicWebhookUrl,
    lineLoginCallbackUrl: env.lineLoginCallbackUrl,
    mongoDb: process.env.MONGODB_DB || "ccare_line_public",
    internalLineApiBaseUrl:
      process.env.INTERNAL_LINE_API_BASE_URL || "http://localhost:4000",
    directSql: false,
  });
});

app.get("/api/line/webhook-config", (req, res) => {
  res.status(200).json({
    publicBaseUrl: env.publicBaseUrl,
    webhookPath: env.lineWebhookPath,
    webhookUrl: env.publicWebhookUrl,
  });
});

app.get("/api/line-public/customers", requireInternalLineToken, async (req, res, next) => {
  try {
    res.status(200).json({
      customers: await publicLineCustomerService.listPublicCustomers(),
    });
  } catch (error) {
    next(error);
  }
});

app.get(
  "/api/line-public/customers/:lineUserId",
  requireInternalLineToken,
  async (req, res, next) => {
  try {
    const publicCustomer =
      await publicLineCustomerService.findPublicCustomerByLineUserId(
        req.params.lineUserId
      );

    if (!publicCustomer) {
      return res.status(404).json({
        error: "Public LINE customer was not found in MongoDB",
      });
    }

    return res.status(200).json({
      publicCustomer,
    });
  } catch (error) {
    return next(error);
  }
  }
);

async function renderPaymentQrCardPng({
  paymentTarget,
  contractId = "-",
  companyName = "-",
  productName = "-",
}) {
  const qrDataUrl = await QRCode.toDataURL(paymentTarget, {
    type: "image/png",
    errorCorrectionLevel: "M",
    margin: 1,
    scale: 10,
  });
  const safeCompanyName = escapeXml(companyName);
  const safeContractId = escapeXml(contractId);
  const safeProductName = escapeXml(productName);

  const svg = `
    <svg width="700" height="760" viewBox="0 0 700 760" xmlns="http://www.w3.org/2000/svg">
      <rect width="700" height="760" rx="10" fill="#ffffff"/>
      <text x="350" y="70" text-anchor="middle" font-family="Arial, Tahoma, sans-serif" font-size="28" font-weight="700" fill="#168982">${safeCompanyName}</text>
      <line x1="85" y1="110" x2="615" y2="110" stroke="#e5e7eb" stroke-width="2"/>
      <rect x="115" y="145" width="470" height="470" fill="#ffffff"/>
      <image x="115" y="145" width="470" height="470" href="${qrDataUrl}"/>
      <line x1="85" y1="650" x2="615" y2="650" stroke="#e5e7eb" stroke-width="2"/>
      <text x="350" y="690" text-anchor="middle" font-family="Arial, Tahoma, sans-serif" font-size="23" font-weight="600" fill="#8a8f98">เลขที่สัญญา : ${safeContractId}</text>
      <text x="350" y="730" text-anchor="middle" font-family="Arial, Tahoma, sans-serif" font-size="23" font-weight="600" fill="#8a8f98">สินเชื่อ : ${safeProductName}</text>
    </svg>
  `;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

app.get("/api/line/payment-qr/:encodedPayload.png", async (req, res, next) => {
  try {
    const decodedPayload = decodeQrPayload(req.params.encodedPayload);
    let cardData;

    try {
      cardData = JSON.parse(decodedPayload);
    } catch (_error) {
      cardData = {
        paymentTarget: decodedPayload,
      };
    }
    const paymentTarget = cardData?.paymentTarget;

    if (!paymentTarget) {
      throw createHttpError(400, "QR payload is required");
    }

    const png = await renderPaymentQrCardPng(cardData);

    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.status(200).send(png);
  } catch (error) {
    return next(error);
  }
});

app.post(
  "/api/line/webhook",
  express.raw({ type: "application/json" }),
  async (req, res, next) => {
    try {
      const signature = req.get("x-line-signature");
      const isValidSignature = lineService.verifyWebhookSignature(
        req.body,
        signature
      );

      if (!isValidSignature) {
        return res.status(401).json({ error: "Invalid webhook signature" });
      }

      const payload = JSON.parse(req.body.toString("utf8"));
      const events = Array.isArray(payload.events) ? payload.events : [];

      if (chatCenter.enabled()) {
        for (const event of events) await chatCenter.request('line-events', { event });
        return res.status(200).json({ ok: true });
      }
      res.status(200).json({ ok: true });
      setImmediate(() => processWebhookEvents(events));
      return undefined;
    } catch (error) {
      return next(error);
    }
  }
);

app.use(express.json());

app.get("/api/line/debug/getpay/:citizenId", requireInternalLineToken, async (req, res, next) => {
  try {
    const getpayData = await getpayService.fetchGetpayByCitizenId(
      req.params.citizenId
    );

    return res.status(200).json({
      found: getpayData.found,
      formattedOsBalance: getpayData.formattedOsBalance,
      records: Array.isArray(getpayData.records)
        ? getpayData.records.map((record) => ({
            contractId: getRecordContractId(record),
            balanceText: getRecordBalanceText(record),
            paymentTarget: getRecordPaymentTarget(record),
          }))
        : [],
    });
  } catch (error) {
    return next(error);
  }
});

async function runPaymentRemindersDebug(req, res, next) {
  try {
    const dateKey = normalizeText(req.query.date);
    const dryRun = String(req.query.dryRun || "true").toLowerCase() !== "false";
    const summary = await paymentReminderService.runPaymentDueReminders({
      ...(dateKey ? { dateKey } : {}),
      dryRun,
    });

    return res.status(200).json(summary);
  } catch (error) {
    return next(error);
  }
}

app.get(
  "/api/line/debug/payment-reminders/run",
  requireInternalLineToken,
  runPaymentRemindersDebug
);
app.post(
  "/api/line/debug/payment-reminders/run",
  requireInternalLineToken,
  runPaymentRemindersDebug
);

app.get("/api/line/debug/reply-preview", requireInternalLineToken, async (req, res, next) => {
  try {
    const messageText = normalizeText(req.query.message || "เช็คยอด");
    const citizenId = digitsOnly(req.query.citizenId);
    const lineUserId = normalizeText(req.query.lineUserId);
    let publicCustomer = null;

    if (lineUserId) {
      publicCustomer =
        await publicLineCustomerService.findPublicCustomerByLineUserId(
          lineUserId
        );
    }

    if (!publicCustomer && citizenId) {
      publicCustomer = {
        verified: true,
        citizenId,
        lineUserId: lineUserId || "debug",
        contracts: [],
      };
    }

    if (!publicCustomer) {
      throw createHttpError(400, "citizenId or lineUserId is required");
    }

    let lineReply;

    if (isContactTopicText(messageText)) {
      lineReply = publicCustomer.verified
        ? {
            reply: `รับเรื่องเรียบร้อยแล้วค่ะ\nหัวข้อ: ${messageText}\n\nกรุณารอสักครู่ เจ้าหน้าที่กำลังตรวจสอบคิวของคุณ`,
            template: "contact_topic_selected",
          }
        : buildRegistrationRequiredReply();
    } else if (isContactAgentText(messageText)) {
      lineReply = publicCustomer.verified
        ? {
            reply: `รับเรื่องเรียบร้อยแล้วค่ะ\nเลขเคส: ตัวอย่างเลขเคส\nหัวข้อ: ${DEFAULT_CONTACT_AGENT_TOPIC}\n\nกรุณารอสักครู่ เจ้าหน้าที่กำลังตรวจสอบคิวของคุณ`,
            template: "contact_agent_case_preview",
          }
        : buildRegistrationRequiredReply();
    } else if (isProblemInquiryText(messageText)) {
      lineReply = publicCustomer.verified
        ? {
            ...buildContactAgentGuidanceReply(
              "เรื่องนี้อาจต้องให้เจ้าหน้าที่ตรวจสอบเพิ่มเติมค่ะ หากต้องการให้เจ้าหน้าที่ดูแลต่อ กดปุ่มติดต่อเจ้าหน้าที่ได้เลยนะคะ"
            ),
            template: "contact_agent_guidance",
          }
        : buildRegistrationRequiredReply();
    } else {
      lineReply = await buildLineReplyFromPublicCustomer({
        lineUserId: publicCustomer.lineUserId,
        publicCustomer,
        messageText,
      });
    }

    return res.status(200).json({
      messageText,
      lineUserId: publicCustomer.lineUserId,
      citizenId: getPublicCustomerCitizenId(publicCustomer),
      verified: Boolean(publicCustomer.verified),
      isBalanceInquiry: isBalanceInquiryText(messageText),
      isPaymentArrangement: isPaymentArrangementText(messageText),
      isPaymentQrRequest: isPaymentQrRequestText(messageText),
      isReceiptRequest: isReceiptRequestText(messageText),
      reply: lineReply.reply,
      template: lineReply.template || null,
      quickReply: lineReply.quickReply || null,
      messages: lineReply.messages || [
        {
          type: "text",
          text: lineReply.reply,
          ...(lineReply.quickReply ? { quickReply: lineReply.quickReply } : {}),
        },
      ],
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/line/customer/login/start", (req, res, next) => {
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
});

app.get("/api/line/customer/login/callback", async (req, res, next) => {
  try {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const errorCode = typeof req.query.error === "string" ? req.query.error : "";

    if (errorCode) {
      const message = encodeURIComponent("LINE Login was cancelled or failed");
      return res.redirect(`${publicFrontendUrl}/line/register?error=${message}`);
    }

    if (!code || !state) {
      throw createHttpError(400, "LINE Login callback is invalid");
    }

    const loginState = lineLoginSessionStore.consumeLoginState(state);

    if (!loginState) {
      throw createHttpError(401, "LINE Login state is invalid or expired");
    }

    const tokenResponse = await lineService.exchangeLineLoginCode(code);
    await lineService.verifyLineIdToken(tokenResponse.id_token, loginState.nonce);
    const lineProfile = await lineService.getLineLoginProfile(
      tokenResponse.access_token
    );
    const lineLoginSessionId = lineLoginSessionStore.createLineLoginSession(
      lineProfile
    );

    return res.redirect(
      `${publicFrontendUrl}/line/register?lineLoginSession=${encodeURIComponent(
        lineLoginSessionId
      )}`
    );
  } catch (error) {
    if (publicFrontendUrl) {
      const message = encodeURIComponent(error.message || "LINE Login callback failed");
      return res.redirect(`${publicFrontendUrl}/line/register?error=${message}`);
    }

    return next(error);
  }
});

app.get("/api/line/customer/login/session/:sessionId", (req, res, next) => {
  try {
    const session =
      lineLoginSessionStore.getLineLoginSession(req.params.sessionId);

    if (!session?.profile) {
      throw createHttpError(401, "LINE Login session is invalid or expired");
    }

    return res.status(200).json({
      lineProfile: session.profile,
      registrationResult: session.registrationResult,
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/line/customer/login/liff-session", async (req, res, next) => {
  try {
    const idToken = normalizeText(req.body?.idToken);
    const accessToken = normalizeText(req.body?.accessToken);

    if (!idToken && !accessToken) {
      throw createHttpError(400, "LIFF token is required");
    }

    const verifiedProfile = idToken
      ? await lineService.verifyLineIdToken(idToken)
      : null;
    const lineProfile = accessToken
      ? await lineService.getLineLoginProfile(accessToken)
      : verifiedProfile;

    if (!lineProfile?.lineUserId) {
      throw createHttpError(401, "LINE profile is invalid");
    }

    if (
      verifiedProfile?.lineUserId &&
      verifiedProfile.lineUserId !== lineProfile.lineUserId
    ) {
      throw createHttpError(401, "LINE token profile mismatch");
    }

    const lineLoginSessionId =
      lineLoginSessionStore.createLineLoginSession(lineProfile);

    return res.status(200).json({
      lineLoginSessionId,
      lineProfile,
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/line/customer/register", async (req, res, next) => {
  try {
    const lineLoginSessionId = normalizeText(req.body?.lineLoginSessionId);
    const idToken = normalizeText(req.body?.idToken);
    const session = lineLoginSessionStore.getLineLoginSession(lineLoginSessionId);
    const lineProfile =
      session?.profile || (idToken ? await lineService.verifyLineIdToken(idToken) : null);

    if (!lineProfile) {
      throw createHttpError(401, "LINE Login session is invalid or expired");
    }

    const draft = getRegistrationDraft(req.body);
    const result = await internalLineApi.verifyCustomer({
      lineProfile,
      draft,
    });

    if (result.publicCustomer) {
      await publicLineCustomerService.upsertPublicCustomer({
        ...result.publicCustomer,
        citizenId: draft.citizenId,
      });
    }

    return res.status(200).json({
      customer: result.customer,
      conversation: null,
    });
  } catch (error) {
    return next(error);
  }
});

async function processWebhookEvents(events, { throwOnError = false } = {}) {
  for (const event of events) {
    try {
      const lineUserId = event.source?.userId;
      const replyToken = event.replyToken || "";

      if (!lineUserId || !replyToken) {
        continue;
      }
      await chatCenter.incoming(event);

      const publicCustomer =
        await publicLineCustomerService.findPublicCustomerByLineUserId(
          lineUserId
        );
      if (chatCenter.enabled() && event.type === 'message' && await isHumanHandledCase(lineUserId)) {
        if (event.message?.type === 'text') await forwardInboundMessageToInternalCase({
          lineUserId, messageText: normalizeText(event.message.text),
          lineEventId: event.webhookEventId || null, lineMessageId: event.message.id || null,
        });
        continue;
      }

      if (event.type === "postback") {
        const postbackAction = getPostbackAction(event);

        if (postbackAction === RATE_CASE_POSTBACK_ACTION) {
          await recordSatisfactionRatingReply({ lineUserId, replyToken, event });
          continue;
        }

        if (
          postbackAction === promotionService.VIEW_ZERO_INTEREST_PROMOTION_ACTION
        ) {
          await lineService.replyMessages(replyToken, [
            promotionService.buildZeroInterestPromotionFlex(),
          ]);
          continue;
        }

        if (
          postbackAction === promotionService.JOIN_ZERO_INTEREST_PROMOTION_ACTION
        ) {
          await lineService.replyMessages(replyToken, [
            promotionService.buildZeroInterestEnrollmentConfirmationFlex(),
          ]);
          continue;
        }

        if (postbackAction === REQUEST_PAYMENT_QR_POSTBACK_ACTION) {
          if (!publicCustomer?.verified) {
            const registrationReply = buildRegistrationRequiredReply();
            await lineService.replyMessages(replyToken, registrationReply.messages);
            continue;
          }

          const lineReply = await buildLineReplyFromPublicCustomer({
            lineUserId,
            publicCustomer,
            messageText: "ขอ QR ชำระเงิน",
          });

          await sendLineReply({ lineUserId, replyToken, lineReply });
          continue;
        }

        if (postbackAction !== CONTACT_AGENT_POSTBACK_ACTION) {
          continue;
        }

        if (!publicCustomer?.verified) {
          const registrationReply = buildRegistrationRequiredReply();
          await lineService.replyMessages(replyToken, registrationReply.messages);
          continue;
        }

        await createContactAgentCaseReply({ lineUserId, replyToken });
        continue;
      }

      if (event.type !== "message") {
        continue;
      }

      if (event.message?.type === "image") {
        if (chatCenter.enabled() && await isHumanHandledCase(lineUserId)) continue;
        await lineService.replyTextMessage(replyToken, PAYMENT_SLIP_RECEIVED_MESSAGE);
        continue;
      }

      if (event.message?.type !== "text") {
        continue;
      }

      const messageText = normalizeText(event.message?.text);
      const lineEventId = event.webhookEventId || null;
      const lineMessageId = event.message?.id || null;

      if (!messageText) {
        continue;
      }

      if (promotionService.isPromotionText(messageText)) {
        await lineService.replyMessages(replyToken, [
          promotionService.buildZeroInterestPromotionFlex(),
        ]);
        continue;
      }

      if (
        !isContactAgentText(messageText) &&
        !isContactTopicText(messageText) &&
        (await isHumanHandledCase(lineUserId))
      ) {
        await forwardInboundMessageToInternalCase({
          lineUserId,
          messageText,
          lineEventId,
          lineMessageId,
        });
        continue;
      }

      if (isContactTopicText(messageText)) {
        if (!publicCustomer?.verified) {
          const registrationReply = buildRegistrationRequiredReply();
          await lineService.replyMessages(replyToken, registrationReply.messages);
          continue;
        }

        const result = await internalLineApi.createCase({
          lineUserId,
          topic: messageText,
          message: messageText,
        });

        await lineService.replyTextMessage(
          replyToken,
          buildCaseCreatedReply(result, messageText)
        );
        continue;
      }

      if (isContactAgentText(messageText)) {
        if (!publicCustomer?.verified) {
          const registrationReply = buildRegistrationRequiredReply();
          await lineService.replyMessages(replyToken, registrationReply.messages);
          continue;
        }

        await replyWithContactAgentConfirmation(replyToken);
        continue;
      }

      if (isProblemInquiryText(messageText)) {
        if (!publicCustomer?.verified) {
          const registrationReply = buildRegistrationRequiredReply();
          await lineService.replyMessages(replyToken, registrationReply.messages);
          continue;
        }

        await lineService.replyTextMessage(
          replyToken,
          "เรื่องนี้อาจต้องให้เจ้าหน้าที่ตรวจสอบเพิ่มเติมค่ะ หากต้องการให้เจ้าหน้าที่ดูแลต่อ กดปุ่มติดต่อเจ้าหน้าที่ได้เลยนะคะ",
          buildContactAgentQuickReply()
        );
        continue;
      }

      scheduleQueuedAiReply({
        lineUserId,
        replyToken,
        publicCustomer,
        messageText,
      });
      continue;
    } catch (error) {
      if (throwOnError) throw error;
      console.error("server_line webhook event failed", {
        error: error.message,
        statusCode: error.statusCode || error.lineStatusCode,
        lineResponseBody: error.lineResponseBody,
      });
    }
  }
}

app.use((error, req, res, _next) => {
  const statusCode = error.statusCode || 500;

  res.status(statusCode).json({
    error: error.message || "Internal server error",
  });
});

async function startServer() {
  try {
    await connectMongo();
    chatCenter.startWorker(processWebhookEvents);
    paymentReminderService.startPaymentReminderScheduler();

    app.listen(env.port, () => {
      console.log(`server_line LINE + Mongo service running on port ${env.port}`);
      if (env.publicWebhookUrl) {
        console.log(`LINE webhook URL: ${env.publicWebhookUrl}`);
      }
      if (env.lineLoginCallbackUrl) {
        console.log(`LINE Login callback URL: ${env.lineLoginCallbackUrl}`);
      }
    });
  } catch (error) {
    console.error("Failed to start server_line", {
      name: error.name,
      message: error.message,
    });
    process.exit(1);
  }
}

function parseDotEnvFile(filePath, { override = false } = {}) {
  const fs = require("fs");
  const loadedKeys = new Set();

  if (!fs.existsSync(filePath)) {
    return loadedKeys;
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

    if (!key) {
      continue;
    }

    if (override || process.env[key] === undefined) {
      process.env[key] = value;
    }

    loadedKeys.add(key);
  }

  return loadedKeys;
}

function loadEnvironment() {
  const projectRoot = path.join(__dirname, "..", "..");
  const serverLineEnvPath = path.join(projectRoot, "server_line", ".env");
  const serverLineKeys = parseDotEnvFile(serverLineEnvPath);

  if (!serverLineKeys.has("PORT") && process.env.PORT === undefined) {
    process.env.PORT = "4001";
  }

  if (!serverLineKeys.has("CLIENT_ORIGIN") && process.env.CLIENT_ORIGIN === undefined) {
    process.env.CLIENT_ORIGIN = "http://localhost:3001";
  }

  if (
    !serverLineKeys.has("INTERNAL_LINE_API_BASE_URL") &&
    process.env.INTERNAL_LINE_API_BASE_URL === undefined
  ) {
    process.env.INTERNAL_LINE_API_BASE_URL = "http://localhost:4000";
  }

  process.env.DATABASE_URL = "";
  process.env.AUTH_API_BASE_URL = "";
  process.env.AUTH_LOGIN_PATH = "";
  process.env.AUTH_PROFILE_PATH = "";

  if (process.env.PUBLIC_BASE_URL && !serverLineKeys.has("LINE_LOGIN_CALLBACK_URL")) {
    process.env.LINE_LOGIN_CALLBACK_URL = `${process.env.PUBLIC_BASE_URL.replace(
      /\/$/,
      ""
    )}/api/line/customer/login/callback`;
  }

  if (process.env.PUBLIC_BASE_URL && !serverLineKeys.has("PUBLIC_FRONTEND_URL")) {
    process.env.PUBLIC_FRONTEND_URL = process.env.PUBLIC_BASE_URL.replace(
      "-4001.",
      "-3001."
    );
  }
}

process.on("SIGINT", async () => {
  paymentReminderService.stopPaymentReminderScheduler();
  await disconnectMongo();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  paymentReminderService.stopPaymentReminderScheduler();
  await disconnectMongo();
  process.exit(0);
});

startServer();

