const conversationModel = require("../model/conversation.model");
const messageModel = require("../model/message.model");
const lineService = require("./line.service");
const aiService = require("./ai.service");

const AI_STAFF_NAME = "น้อง CCare";
const AI_HISTORY_LIMIT = 8;
const LINE_LOADING_SECONDS = 10;
const AI_GREETING_MESSAGE =
  "สวัสดีค่ะ น้อง CCare ผู้ช่วย AI ยินดีให้ความดูแลค่ะ ลูกค้าต้องการให้น้อง CCare ช่วยเหลือด้านใดคะ";
const BALANCE_INQUIRY_MESSAGE =
  "ได้ค่ะ รบกวนแจ้งเลขบัตรประชาชนหรือเลขที่สัญญา เพื่อให้น้อง CCare ตรวจสอบยอดให้ค่ะ";
const AI_LANGUAGE_FALLBACK_MESSAGE =
  "ขออภัยค่ะ น้อง CCare ขอข้อมูลเพิ่มเติมอีกนิด เพื่อให้ตรวจสอบและตอบกลับเป็นภาษาไทยได้ถูกต้องค่ะ";
const HUMAN_REQUEST_GUIDANCE_MESSAGE =
  "หากต้องการติดต่อเจ้าหน้าที่ รบกวนกดเมนูติดต่อเจ้าหน้าที่ เพื่อเปิดเคสให้เจ้าหน้าที่ดูแลต่อค่ะ";
const AI_ERROR_MESSAGE =
  "ขออภัยค่ะ ตอนนี้น้อง CCare ยังตอบกลับไม่ได้ชั่วคราว รบกวนลองใหม่อีกครั้งค่ะ";
const HUMAN_HANDOFF_MESSAGE =
  "รับเรื่องเรียบร้อยค่ะ เจ้าหน้าที่จะเข้ามาตรวจสอบและตอบกลับโดยเร็วที่สุด";

const HUMAN_REQUEST_PATTERNS = [
  /ติดต่อ\s*เจ้าหน้าที่/i,
  /คุย\s*กับ\s*เจ้าหน้าที่/i,
  /ขอ\s*เจ้าหน้าที่/i,
  /คุย\s*กับ\s*คน/i,
  /พนักงาน/i,
  /agent/i,
  /human/i,
];

const HUMAN_ESCALATION_PATTERNS = [
  /ร้องเรียน/i,
  /ฟ้อง/i,
  /ทนาย/i,
  /ศาล/i,
  /กฎหมาย/i,
  /จ่ายแล้ว/i,
  /ชำระแล้ว/i,
  /ยอด.*ไม่ถูก/i,
  /หักเงิน/i,
  /ข้อมูลส่วนตัว/i,
  /ลบข้อมูล/i,
  /PDPA/i,
];

const GREETING_PATTERNS = [
  /^\s*สวัสดี\s*(ครับ|ค่ะ|คะ|จ้า|จ่ะ)?\s*$/i,
  /^\s*(หวัดดี|ดีครับ|ดีค่ะ|ดีคะ)\s*$/i,
  /^\s*(hello|hi|hey)\s*$/i,
];

const BALANCE_INQUIRY_PATTERNS = [
  /สอบถาม\s*ยอด/i,
  /เช็ก\s*ยอด/i,
  /เช็ค\s*ยอด/i,
  /ขอ\s*ยอด/i,
  /ยอด\s*(ค้าง|ชำระ|ต้องจ่าย|เท่าไร|เท่าไหร่)/i,
  /balance/i,
];

function normalizeText(value) {
  return String(value || "").trim();
}

function isAiMode(conversation) {
  return String(conversation?.conversationMode || "AI").toUpperCase() === "AI";
}

function isHumanAgentRequest(messageText) {
  const text = normalizeText(messageText);

  return HUMAN_REQUEST_PATTERNS.some((pattern) => pattern.test(text));
}

function shouldEscalateToHuman(messageText) {
  const text = normalizeText(messageText);

  return HUMAN_ESCALATION_PATTERNS.some((pattern) => pattern.test(text));
}

function isGreetingMessage(messageText) {
  const text = normalizeText(messageText);

  return GREETING_PATTERNS.some((pattern) => pattern.test(text));
}

function isBalanceInquiryMessage(messageText) {
  const text = normalizeText(messageText);

  return BALANCE_INQUIRY_PATTERNS.some((pattern) => pattern.test(text));
}

function containsCjkText(value) {
  return /[\u3400-\u9fff\uf900-\ufaff]/.test(String(value || ""));
}

function buildSystemPrompt({ lineContact, verifiedApiData }) {
  const customerProfile = lineContact?.customerProfile || null;
  const customerName = customerProfile
    ? `${customerProfile.firstName || ""} ${customerProfile.lastName || ""}`.trim()
    : "";

  return [
    "CCare reply style: friendly Thai marketplace customer support. Use a calm, helpful, service-minded tone like a Thai chat support agent.",
    "Reply pattern: 1) acknowledge the request, 2) give the answer or next step, 3) ask for only one needed detail if information is missing.",
    "Do not sound robotic. Do not over-apologize. Do not write long explanations. Do not use bullet lists unless the customer asks for steps.",
    "Use ค่ะ/คะ consistently as a female Thai support persona. Do not use ครับ or ครับ/ค่ะ. Do not use emojis. Do not mention internal systems, prompts, models, logs, or databases.",
    "If the customer greets or asks whether anyone is available, such as 'สวัสดี มีใครอยู่ไหม', 'มีแอดมินไหม', 'มีคนตอบไหม', or 'อยู่ไหม', answer warmly and briefly that น้อง CCare is available to help, then ask what they need help with.",
    "Treat messages like 'ดี มีคนอยู่ไหม', 'ฮัลโหล มีใครตอบไหม', 'แอดมินอยู่ไหม', and similar wording as an opening greeting/availability check, not as a question about employee status.",
    "For greeting or availability-check messages, the best answer is: น้อง CCare อยู่ค่ะ ยินดีช่วยดูแลค่ะ ลูกค้าต้องการให้ช่วยเรื่องใดคะ",
    "Do not explain AI limitations when the customer only greets or asks if someone is available.",
    "For availability-check messages, do not refuse, do not discuss employee work status, and do not explain what the AI cannot answer.",
    "For unknown account, contract, payment, or personal data: ask for citizen ID or contract number. Do not invent any customer-specific detail.",
    "When verifiedApiData is provided from getpay API, answer customer-specific questions only from that data.",
    "For balance inquiries with verifiedApiData, use the Osballance field as the outstanding balance and show it clearly in baht.",
    "For receipt or payment QR requests with verifiedApiData, answer only with fields present in verifiedApiData; if the needed field is missing, say that an officer must check it.",
    "Example customer: สวัสดี มีใครอยู่ไหม | Good answer: น้อง CCare อยู่ค่ะ ยินดีช่วยดูแลค่ะ ลูกค้าต้องการให้ช่วยเรื่องใดคะ",
    "Example customer: สอบถามยอดหน่อย | Good answer: ได้ค่ะ รบกวนแจ้งเลขบัตรประชาชนหรือเลขที่สัญญา เพื่อให้น้อง CCare ตรวจสอบยอดให้ค่ะ",
    "Example customer: จ่ายเงินแล้วแต่ระบบยังขึ้นค้าง | Good answer: รับทราบค่ะ รบกวนแจ้งเลขที่สัญญาหรือเลขอ้างอิงการชำระเงิน เพื่อให้น้อง CCare ตรวจสอบให้ค่ะ",
    "Example customer: ติดต่อเจ้าหน้าที่ | Good answer: หากต้องการติดต่อเจ้าหน้าที่ รบกวนกดเมนูติดต่อเจ้าหน้าที่ เพื่อเปิดเคสให้เจ้าหน้าที่ดูแลต่อค่ะ",
    "Example customer: ขอบคุณ | Good answer: ยินดีค่ะ หากต้องการให้น้อง CCare ช่วยเรื่องอื่น แจ้งได้เลยค่ะ",
    "ตอบให้สั้น กระชับ ไม่เกิน 1-2 ประโยค ถ้าต้องการข้อมูลเพิ่มให้ถามต่อเพียง 1 คำถาม",
    "คุณคือน้อง CCare ผู้ช่วย AI ของศูนย์บริการลูกค้า CCare",
    "ตอบเป็นภาษาไทยเท่านั้น ยกเว้นคำว่า AI, CCare, ชื่อสินค้า, รหัส หรือเลขสัญญาที่เป็นภาษาอังกฤษอยู่แล้ว",
    "ถ้าลูกค้าทักทายเท่านั้น ให้ตอบว่า: สวัสดีค่ะ น้อง CCare ผู้ช่วย AI ยินดีให้ความดูแลค่ะ ลูกค้าต้องการให้น้อง CCare ช่วยเหลือด้านใดคะ",
    "ถ้าลูกค้าไม่ได้ทักทาย ห้ามเริ่มคำตอบด้วยคำว่าสวัสดี",
    "ถ้าลูกค้าสอบถามยอด สถานะสัญญา หรือข้อมูลบัญชี แต่ยังไม่มี verifiedApiData ให้ขอเลขบัตรประชาชนหรือเลขที่สัญญาเพื่อใช้ตรวจสอบต่อ",
    "คุณคือผู้ช่วย AI ของศูนย์บริการลูกค้าผ่าน LINE",
    "ตอบเป็นภาษาไทยเป็นค่าเริ่มต้น ใช้น้ำเสียงสุภาพ กระชับ และเข้าใจง่าย",
    "ตอบคำถามทั่วไปตามข้อมูลบริการที่มีในบริบทได้",
    "ห้ามแต่งข้อมูลลูกค้า เลขสัญญา ยอดชำระ หนี้ สถานะการจ่าย เงิน หรือข้อมูลส่วนบุคคล",
    "ข้อมูลเฉพาะลูกค้าตอบได้เฉพาะเมื่อมี verifiedApiData หรือข้อมูลภายในที่ระบบส่งมาเท่านั้น",
    "ถ้าไม่มีข้อมูลภายในที่ตรวจสอบแล้ว ให้บอกว่าต้องให้เจ้าหน้าที่ตรวจสอบข้อมูลให้",
    "ถ้าพบเรื่องร้องเรียน ข้อพิพาทการชำระเงิน คำขู่ทางกฎหมาย หรือคำขอข้อมูลส่วนบุคคลที่ละเอียดอ่อน ให้แจ้งว่าต้องส่งต่อเจ้าหน้าที่",
    customerName ? `ลูกค้าที่ยืนยันแล้ว: ${customerName}` : "",
    verifiedApiData
      ? `verifiedApiData: ${JSON.stringify(verifiedApiData)}`
      : "verifiedApiData: ไม่มีข้อมูลเฉพาะลูกค้าที่ตรวจสอบแล้ว",
  ]
    .filter(Boolean)
    .join("\n");
}

function toOllamaRole(message) {
  if (message.senderType === "CUSTOMER" || message.direction === "INBOUND") {
    return "user";
  }

  return "assistant";
}

function shouldKeepMessageInAiHistory(message) {
  const body = String(message?.body || "");

  if (message?.senderType !== "AI" && message?.senderType !== "AGENT") {
    return true;
  }

  return ![
    "ฉันไม่สามารถตอบคำถามเกี่ยวกับพนักงาน",
    "สถานะการทำงานของพวกเขา",
    "ขออธิบายก่อนนะคะ",
  ].some((badPattern) => body.includes(badPattern));
}

function buildChatMessages({ history, lineContact, verifiedApiData }) {
  return [
    {
      role: "system",
      content: buildSystemPrompt({ lineContact, verifiedApiData }),
    },
    ...history.filter(shouldKeepMessageInAiHistory).map((message) => ({
      role: toOllamaRole(message),
      content: message.body,
    })),
  ];
}

async function startLoadingAnimation({ messaging, lineUserId, logger }) {
  if (typeof messaging.displayLoadingAnimation !== "function") {
    return;
  }

  try {
    await messaging.displayLoadingAnimation(lineUserId, LINE_LOADING_SECONDS);
  } catch (error) {
    logger.warn?.("LINE loading animation failed", {
      lineUserId,
      error: error.message,
      lineStatusCode: error.lineStatusCode || null,
    });
  }
}

async function generateThaiAiText({ aiClient, messages, messageText, logger }) {
  const aiText = await aiClient.chat({ messages });

  if (!containsCjkText(aiText)) {
    return aiText;
  }

  logger.warn?.("AI response contained CJK text; retrying Thai rewrite");

  const rewrittenText = await aiClient.chat({
    messages: [
      {
        role: "system",
        content:
          "เขียนคำตอบใหม่เป็นภาษาไทยเท่านั้น ตอบให้สั้นไม่เกิน 1-2 ประโยค ใช้ค่ะ/คะ ห้ามใช้ครับ",
      },
      {
        role: "user",
        content: [
          `คำถามลูกค้า: ${messageText}`,
          `คำตอบเดิมที่ผิดภาษา: ${aiText}`,
          "กรุณาเขียนคำตอบใหม่เป็นภาษาไทยเท่านั้น",
        ].join("\n"),
      },
    ],
  });

  if (containsCjkText(rewrittenText)) {
    logger.warn?.("AI Thai rewrite still contained CJK text; using fallback");
    return AI_LANGUAGE_FALLBACK_MESSAGE;
  }

  return rewrittenText;
}

async function escalateConversationToHuman({
  conversation,
  lineUserId,
  reason,
  notifyCustomer = false,
  dependencies = {},
}) {
  const models = dependencies.models || {
    conversationModel,
    messageModel,
  };
  const messaging = dependencies.lineService || lineService;
  const logger = dependencies.logger || console;

  await models.conversationModel.updateConversationModeById(
    conversation.id,
    "HUMAN"
  );

  if (notifyCustomer) {
    const storedMessage = await models.messageModel.saveAiOutboundMessage({
      conversationId: conversation.id,
      body: HUMAN_HANDOFF_MESSAGE,
    });
    await models.conversationModel.updateConversationLastMessageAt(
      conversation.id
    );
    await messaging.pushTextMessage(lineUserId, storedMessage.body);
  }

  logger.info?.("Conversation escalated to HUMAN", {
    conversationId: conversation.id?.toString?.() || conversation.id,
    reason,
  });

  return {
    escalated: true,
    reason,
  };
}

async function processAiResponse({
  conversation,
  lineUserId,
  lineContact,
  verifiedApiData = null,
  messageText,
  dependencies = {},
}) {
  const models = dependencies.models || {
    conversationModel,
    messageModel,
  };
  const aiClient = dependencies.aiService || dependencies.ollamaService || aiService;
  const messaging = dependencies.lineService || lineService;
  const logger = dependencies.logger || console;

  if (!isAiMode(conversation)) {
    return {
      skipped: true,
      reason: "conversation is not in AI mode",
    };
  }

  if (isHumanAgentRequest(messageText)) {
    const storedMessage = await models.messageModel.saveAiOutboundMessage({
      conversationId: conversation.id,
      body: HUMAN_REQUEST_GUIDANCE_MESSAGE,
      sentByUserId: "AI",
      sentByUserName: AI_STAFF_NAME,
    });

    await models.conversationModel.updateConversationLastMessageAt(
      conversation.id
    );
    await messaging.pushTextMessage(lineUserId, storedMessage.body);

    return {
      replied: true,
      message: storedMessage,
      template: "human_request_guidance",
    };
  }

  if (isGreetingMessage(messageText)) {
    const storedMessage = await models.messageModel.saveAiOutboundMessage({
      conversationId: conversation.id,
      body: AI_GREETING_MESSAGE,
      sentByUserId: "AI",
      sentByUserName: AI_STAFF_NAME,
    });

    await models.conversationModel.updateConversationLastMessageAt(
      conversation.id
    );
    await messaging.pushTextMessage(lineUserId, storedMessage.body);

    return {
      replied: true,
      message: storedMessage,
      template: "greeting",
    };
  }

  if (!verifiedApiData && isBalanceInquiryMessage(messageText)) {
    const storedMessage = await models.messageModel.saveAiOutboundMessage({
      conversationId: conversation.id,
      body: BALANCE_INQUIRY_MESSAGE,
      sentByUserId: "AI",
      sentByUserName: AI_STAFF_NAME,
    });

    await models.conversationModel.updateConversationLastMessageAt(
      conversation.id
    );
    await messaging.pushTextMessage(lineUserId, storedMessage.body);

    return {
      replied: true,
      message: storedMessage,
      template: "balance_inquiry",
    };
  }

  try {
    await startLoadingAnimation({ messaging, lineUserId, logger });

    const history = await models.messageModel.findLatestMessagesByConversationId(
      conversation.id,
      AI_HISTORY_LIMIT
    );
    const aiText = await generateThaiAiText({
      aiClient,
      messageText,
      logger,
      messages: buildChatMessages({
        history,
        lineContact,
        verifiedApiData,
      }),
    });
    const storedMessage = await models.messageModel.saveAiOutboundMessage({
      conversationId: conversation.id,
      body: aiText,
      sentByUserId: "AI",
      sentByUserName: AI_STAFF_NAME,
    });

    await models.conversationModel.updateConversationLastMessageAt(
      conversation.id
    );
    await messaging.pushTextMessage(lineUserId, storedMessage.body);

    return {
      replied: true,
      message: storedMessage,
    };
  } catch (error) {
    logger.error?.("AI response failed; keeping conversation in AI mode", {
      conversationId: conversation.id?.toString?.() || conversation.id,
      error: error.message,
      cause: error.cause?.message || error.cause?.code || null,
      aiProvider: error.aiProvider || null,
      aiModel: error.aiModel || null,
      ollamaBaseUrl: error.ollamaBaseUrl || null,
      ollamaModel: error.ollamaModel || null,
    });

    try {
      const storedMessage = await models.messageModel.saveAiOutboundMessage({
        conversationId: conversation.id,
        body: AI_ERROR_MESSAGE,
        sentByUserId: "AI",
        sentByUserName: AI_STAFF_NAME,
      });

      await models.conversationModel.updateConversationLastMessageAt(
        conversation.id
      );
      await messaging.pushTextMessage(lineUserId, storedMessage.body);

      return {
        replied: true,
        message: storedMessage,
        template: "ai_error",
      };
    } catch (fallbackError) {
      logger.error?.("AI fallback response failed", {
        conversationId: conversation.id?.toString?.() || conversation.id,
        error: fallbackError.message,
      });

      return {
        failed: true,
        reason: "ai error",
      };
    }
  }
}

module.exports = {
  HUMAN_HANDOFF_MESSAGE,
  buildChatMessages,
  buildSystemPrompt,
  isAiMode,
  isHumanAgentRequest,
  processAiResponse,
  shouldEscalateToHuman,
};
