const PRIVATE_INTENT_PATTERNS = [
  /ยอด/i,
  /ค้าง/i,
  /ชำระ/i,
  /จ่าย/i,
  /โอนเงิน/i,
  /qr/i,
  /คิวอาร์/i,
  /ใบเสร็จ/i,
  /receipt/i,
  /invoice/i,
  /สัญญา/i,
  /เลขบัตร/i,
  /ข้อมูลส่วนตัว/i,
  /บัญชี/i,
  /balance/i,
  /payment/i,
  /pay/i,
];

const INTENT = Object.freeze({
  GENERAL: "GENERAL",
  GREETING: "GREETING",
  PROTECTED: "PROTECTED",
});

const GENERAL_CONVERSATION_PATTERNS = [
  /^(มี\s*(คน|ใคร|แอดมิน).*(อยู่|ตอบ).*ไหม|อยู่ไหม|มีใครอยู่ไหม|มีคนตอบไหม)$/i,
  /^(ช่วยอะไรได้บ้าง|มีอะไรให้ช่วย|สอบถามทั่วไป|อยากคุย|คุยเล่น|พูดคุย)(?:\s|$|[!?])/i,
];

function normalizeIntentText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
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

function requiresVerificationByRule(messageText) {
  const text = normalizeIntentText(messageText);

  if (!text) {
    return false;
  }

  return PRIVATE_INTENT_PATTERNS.some((pattern) => pattern.test(text));
}

function normalizeConversationText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[!?.,…]+/g, "")
    .replace(/\s+/g, " ");
}

function isGreeting(messageText) {
  const text = normalizeConversationText(messageText);

  if (!text) {
    return false;
  }

  if (
    /^(?:สวัสดี|หวัดดี)(?:ครับ|ค่ะ|คะ|จ้า|จ๊ะ)?$/.test(text) ||
    /^(?:ดีครับ|ดีค่ะ|ดีคะ)$/.test(text)
  ) {
    return true;
  }

  const compactText = text.replace(/\s+/g, "");
  return /^(?:hel+o+w*|hi+|hey+)$/.test(compactText);
}

function isGeneralConversation(messageText) {
  const text = normalizeConversationText(messageText);

  return GENERAL_CONVERSATION_PATTERNS.some((pattern) => pattern.test(text));
}

function classifyIntent(messageText) {
  if (requiresVerificationByRule(messageText)) {
    return INTENT.PROTECTED;
  }

  if (isGreeting(messageText)) {
    return INTENT.GREETING;
  }

  return INTENT.GENERAL;
}

function requiresVerification({ messageText } = {}) {
  return classifyIntent(messageText) === INTENT.PROTECTED;
}

module.exports = {
  INTENT,
  classifyIntent,
  isGreeting,
  requiresVerification,
  requiresVerificationByRule,
};
