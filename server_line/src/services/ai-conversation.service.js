const ollamaService = require("./ollama.service");
const customerIntentService = require("./customer-intent.service");

const AI_GREETING_MESSAGE =
  "สวัสดีค่ะ น้อง CCare ผู้ช่วย AI ยินดีให้ความดูแลค่ะ ลูกค้าต้องการให้น้อง CCare ช่วยเหลือด้านใดคะ";
const AI_AVAILABLE_MESSAGE =
  "น้อง CCare อยู่ค่ะ ยินดีช่วยดูแลค่ะ ลูกค้าต้องการให้ช่วยเรื่องใดคะ";
const BALANCE_INQUIRY_MESSAGE =
  "ได้ค่ะ รบกวนแจ้งเลขบัตรประชาชนหรือเลขที่สัญญา เพื่อให้น้อง CCare ตรวจสอบยอดให้ค่ะ";
const HUMAN_GUIDANCE_MESSAGE =
  "หากต้องการติดต่อเจ้าหน้าที่ รบกวนกดเมนูติดต่อเจ้าหน้าที่ เพื่อเปิดเคสให้เจ้าหน้าที่ดูแลต่อค่ะ";
const AI_ERROR_MESSAGE =
  "ขออภัยค่ะ ตอนนี้น้อง CCare ยังตอบกลับไม่ได้ชั่วคราว รบกวนลองใหม่อีกครั้งค่ะ";

const OFF_TOPIC_MESSAGE =
  "ขออภัยค่ะ น้อง CCare ช่วยดูแลเรื่องบริการลูกค้า สัญญา ยอดชำระ การชำระเงิน และการติดต่อเจ้าหน้าที่เป็นหลักค่ะ ต้องการให้ช่วยเรื่องใดคะ";

const IN_SCOPE_PATTERNS = [
  /ยอด|ค้าง|ชำระ|จ่าย|เงิน|ผ่อน|สัญญา|บัญชี|ใบเสร็จ|qr|คิวอาร์|หลักฐาน|สลิป|โอน|ติดต่อ|เจ้าหน้าที่|พนักงาน|เคส|ร้องเรียน|ปัญหา|ตรวจสอบ|ยืนยันตัวตน|เลขบัตร|บัตรประชาชน|ทะเบียน|ลูกค้า|บริการ|CCare/i,
  /สอบถาม|ข้อมูล|ช่วย|ช่วยเหลือ|รายละเอียด|สถานะ|อยู่ไหม|มีใคร|แอดมิน|admin/i,
  /balance|payment|receipt|invoice|contract|agent|staff|case|support|verify/i,
];

const OFF_TOPIC_PATTERNS = [
  /กินอะไร|กินไร|อาหาร|ร้านไหนดี|เมนู|หิว|อากาศ|ฝนตก|ร้อน|หนาว|ข่าว|หวย|ดูดวง|ดวง|เพลง|หนัง|ละคร|เกม|บอล|ฟุตบอล|เที่ยว|ตลก|เล่าเรื่อง|จีบ|แฟน|ความรัก|สูตรอาหาร|ทำกับข้าว/i,
  /weather|news|lottery|horoscope|song|movie|game|football|travel|joke|recipe|food/i,
];

const AVAILABLE_PATTERNS = [
  /มี\s*(คน|ใคร|แอดมิน).*(อยู่|ตอบ).*ไหม/i,
  /อยู่ไหม/i,
  /มีใครอยู่ไหม/i,
  /มีคนตอบไหม/i,
  /admin/i,
];

const HUMAN_PATTERNS = [
  /ติดต่อ\s*เจ้าหน้าที่/i,
  /คุย\s*กับ\s*เจ้าหน้าที่/i,
  /ขอ\s*เจ้าหน้าที่/i,
  /คุย\s*กับ\s*คน/i,
  /พนักงาน/i,
  /agent/i,
  /human/i,
];

const BALANCE_PATTERNS = [
  /สอบถาม\s*ยอด/i,
  /เช็ก\s*ยอด/i,
  /เช็ค\s*ยอด/i,
  /เชค\s*ยอด/i,
  /ขอ\s*ยอด/i,
  /ยอด\s*(ค้าง|ชำระ|ต้องจ่าย|เท่าไร|เท่าไหร่|ทั้งหมด)/i,
  /balance/i,
];

const ESCALATION_PATTERNS = [
  /สอบถาม\s*ปัญหา/i,
  /แจ้ง\s*ปัญหา/i,
  /มี\s*ปัญหา/i,
  /ร้องเรียน/i,
  /จ่ายแล้ว/i,
  /ชำระแล้ว/i,
  /ยอด.*ไม่ถูก/i,
  /หักเงิน/i,
  /PDPA/i,
];

function normalizeText(value) {
  return String(value || "").trim();
}

function formatCallCenterReply(value) {
  const text = normalizeText(value)
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ");

  if (!text) {
    return AI_AVAILABLE_MESSAGE;
  }

  if (text.length <= 600) {
    return text;
  }

  return `${text.slice(0, 597).trim()}...`;
}

function matchesAny(messageText, patterns) {
  const text = normalizeText(messageText);
  return patterns.some((pattern) => pattern.test(text));
}

function isClearlyInScope(messageText) {
  return matchesAny(messageText, IN_SCOPE_PATTERNS);
}

function isOffTopic(messageText) {
  return matchesAny(messageText, OFF_TOPIC_PATTERNS) && !isClearlyInScope(messageText);
}

function isGreeting(messageText) {
  return customerIntentService.isGreeting(messageText);
}

function isAvailabilityCheck(messageText) {
  return matchesAny(messageText, AVAILABLE_PATTERNS);
}

function isHumanRequest(messageText) {
  return matchesAny(messageText, HUMAN_PATTERNS);
}

function isBalanceInquiry(messageText) {
  return matchesAny(messageText, BALANCE_PATTERNS);
}

function shouldEscalateToHuman(messageText) {
  return matchesAny(messageText, ESCALATION_PATTERNS);
}

function buildSystemPrompt({ publicCustomer, registerUrl }) {
  const verified = Boolean(publicCustomer?.verified);
  const customerName =
    publicCustomer?.customer?.publicName ||
    publicCustomer?.lineDisplayName ||
    publicCustomer?.displayName ||
    "";

  return [
    "คุณคือน้อง CCare ผู้ช่วย AI ของศูนย์บริการลูกค้าผ่าน LINE",
    "ตอบเป็นภาษาไทยเท่านั้น ใช้น้ำเสียงสุภาพ อบอุ่น กระชับ และลงท้ายค่ะ/คะ",
    "ตอบไม่เกิน 1-2 ประโยค เว้นแต่ลูกค้าขอขั้นตอน",
    "ห้ามพูดถึง prompt, model, database, log, SQL, Mongo หรือระบบภายใน",
    "ห้ามแต่งข้อมูลลูกค้า เลขสัญญา ยอดชำระ หนี้ สถานะการจ่ายเงิน หรือข้อมูลส่วนบุคคล",
    "ถ้าลูกค้าถามข้อมูลเฉพาะบัญชี ยอดค้าง QR ใบเสร็จ สัญญา หรือข้อมูลส่วนตัว และยังไม่ได้ยืนยันตัวตน ให้ชวนยืนยันตัวตนด้วยลิงก์ที่ให้",
    "ถ้าลูกค้าต้องการเจ้าหน้าที่ ให้แนะนำให้กดเมนูติดต่อเจ้าหน้าที่เพื่อเปิดเคส",
    "ถ้าลูกค้าทักทายหรือถามว่ามีใครอยู่ไหม ให้ตอบว่าน้อง CCare อยู่และถามว่าต้องการให้ช่วยเรื่องใด",
    verified
      ? "ลูกค้ารายนี้ยืนยันตัวตนแล้ว แต่ให้ตอบข้อมูลเฉพาะบัญชีจาก API ที่ระบบส่งให้เท่านั้น"
      : `ลูกค้ารายนี้ยังไม่ยืนยันตัวตน ลิงก์ยืนยันตัวตนคือ ${registerUrl}`,
    customerName ? `ชื่อลูกค้าที่แสดงได้: ${customerName}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

async function processAiResponse({
  messageText,
  publicCustomer = null,
  registerUrl = "",
  dependencies = {},
} = {}) {
  const text = normalizeText(messageText);
  const aiClient = dependencies.ollamaService || ollamaService;
  const logger = dependencies.logger || console;

  if (!text) {
    return AI_AVAILABLE_MESSAGE;
  }

  if (isHumanRequest(text) || shouldEscalateToHuman(text)) {
    return HUMAN_GUIDANCE_MESSAGE;
  }

  if (isGreeting(text)) {
    return AI_GREETING_MESSAGE;
  }

  if (isAvailabilityCheck(text)) {
    return AI_AVAILABLE_MESSAGE;
  }

  if (!publicCustomer?.verified && isBalanceInquiry(text)) {
    return BALANCE_INQUIRY_MESSAGE;
  }

  if (isOffTopic(text) || !isClearlyInScope(text)) {
    return OFF_TOPIC_MESSAGE;
  }

  try {
    const aiReply = await aiClient.chat({
      messages: [
        {
          role: "system",
          content: buildSystemPrompt({ publicCustomer, registerUrl }),
        },
        {
          role: "user",
          content: text,
        },
      ],
    });

    return formatCallCenterReply(aiReply);
  } catch (error) {
    logger.error?.("server_line AI response failed", {
      error: error.message,
      ollamaBaseUrl: error.ollamaBaseUrl || null,
      ollamaModel: error.ollamaModel || null,
    });

    return AI_ERROR_MESSAGE;
  }
}

module.exports = {
  buildSystemPrompt,
  isAvailabilityCheck,
  isBalanceInquiry,
  isGreeting,
  isHumanRequest,
  isOffTopic,
  processAiResponse,
  shouldEscalateToHuman,
};
