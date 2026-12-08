const test = require("node:test");
const assert = require("node:assert/strict");
const {
  HUMAN_HANDOFF_MESSAGE,
  buildChatMessages,
  buildSystemPrompt,
  processAiResponse,
} = require("../services/ai-conversation.service");
const {
  handleCustomerImageEvent,
  handleCustomerTextEvent,
  processWebhookEvents,
} = require("../controller/line.controller");

function createAiDeps({ chat, history = [] } = {}) {
  const calls = {
    loadingAnimations: [],
    pushedMessages: [],
    savedAiMessages: [],
    modeUpdates: [],
    lastMessageUpdates: [],
    historyRequests: [],
  };
  const deps = {
    calls,
    models: {
      conversationModel: {
        updateConversationModeById: async (conversationId, conversationMode) => {
          calls.modeUpdates.push({ conversationId, conversationMode });
          return { id: conversationId, conversationMode };
        },
        updateConversationLastMessageAt: async (conversationId) => {
          calls.lastMessageUpdates.push(conversationId);
        },
      },
      messageModel: {
        findLatestMessagesByConversationId: async (conversationId, limit) => {
          calls.historyRequests.push({ conversationId, limit });
          return history;
        },
        saveAiOutboundMessage: async ({ conversationId, body }) => {
          const message = {
            id: String(calls.savedAiMessages.length + 1),
            conversationId: conversationId.toString(),
            direction: "OUTBOUND",
            senderType: "AI",
            body,
          };
          calls.savedAiMessages.push(message);
          return message;
        },
      },
    },
    lineService: {
      displayLoadingAnimation: async (lineUserId, loadingSeconds) => {
        calls.loadingAnimations.push({ lineUserId, loadingSeconds });
      },
      pushTextMessage: async (lineUserId, body) => {
        calls.pushedMessages.push({ lineUserId, body });
      },
      pushMessages: async (lineUserId, messages) => {
        calls.pushedMessages.push({ lineUserId, messages });
      },
    },
    ollamaService: {
      chat:
        chat ||
        (async () => {
          calls.chatCalled = true;
          return "สวัสดีค่ะ ยินดีให้บริการ";
        }),
    },
    logger: {
      error: () => {},
      info: () => {},
    },
  };

  return deps;
}

function createImageDeps({
  imageType = "payment_slip",
  isVerified = true,
  slipScore,
  confidence,
} = {}) {
  const calls = {
    inboundMessages: [],
    outboundMessages: [],
    pushedMessages: [],
    loadingAnimations: [],
    contentRequests: [],
    classificationRequests: [],
    lastMessageUpdates: [],
  };

  return {
    calls,
    models: {
      messageModel: {
        checkDuplicateLineEvent: async () => false,
        saveInboundMessageIfNew: async ({ conversationId, body }) => {
          calls.inboundMessages.push({ conversationId, body });
          return {
            created: true,
            message: {
              id: "inbound-1",
              conversationId: String(conversationId),
              body,
            },
          };
        },
        saveAiOutboundMessage: async ({ conversationId, body }) => {
          const message = {
            id: "outbound-1",
            conversationId: String(conversationId),
            direction: "OUTBOUND",
            senderType: "AI",
            body,
          };
          calls.outboundMessages.push(message);
          return message;
        },
      },
      lineContactModel: {
        findOrCreateLineContact: async () => ({
          id: 99n,
          isVerified,
        }),
      },
      conversationModel: {
        findOrCreateOpenConversation: async () => ({
          id: 77n,
          caseNumber: "CC-TEST",
        }),
        updateConversationLastMessageAt: async (conversationId) => {
          calls.lastMessageUpdates.push(conversationId);
        },
      },
    },
    lineService: {
      displayLoadingAnimation: async (lineUserId, loadingSeconds) => {
        calls.loadingAnimations.push({ lineUserId, loadingSeconds });
      },
      getMessageContent: async (messageId) => {
        calls.contentRequests.push(messageId);
        return {
          buffer: Buffer.from("fake-image"),
          contentType: "image/jpeg",
        };
      },
      pushTextMessage: async (lineUserId, body) => {
        calls.pushedMessages.push({ lineUserId, body });
      },
      replyTextMessage: async () => {},
    },
    slipDetectorService: {
      classifyImageBuffer: async (buffer, options) => {
        calls.classificationRequests.push({ buffer, options });
        return {
          type: imageType,
          confidence:
            confidence || (imageType === "payment_slip" ? "high" : "low"),
          slipScore:
            typeof slipScore === "number"
              ? slipScore
              : imageType === "payment_slip"
                ? 6
                : 0,
          text: "",
        };
      },
    },
    logger: {
      warn: () => {},
    },
  };
}

function createTextEventDeps({
  isVerified = false,
  needsVerification = false,
  customerProfile = null,
  getpayData = null,
} = {}) {
  const calls = {
    inboundMessages: [],
    outboundMessages: [],
    lastMessageUpdates: [],
    processAiResponses: [],
    pushedMessages: [],
    repliedMessages: [],
    loadingAnimations: [],
    getpayRequests: [],
  };

  return {
    calls,
    models: {
      messageModel: {
        checkDuplicateLineEvent: async () => false,
        saveInboundMessageIfNew: async ({ conversationId, body }) => {
          calls.inboundMessages.push({ conversationId, body });
          return {
            created: true,
            message: {
              id: "inbound-text-1",
              conversationId: String(conversationId),
              body,
            },
          };
        },
        saveAiOutboundMessage: async ({ conversationId, body }) => {
          const message = {
            id: "outbound-text-1",
            conversationId: String(conversationId),
            direction: "OUTBOUND",
            senderType: "AI",
            body,
          };
          calls.outboundMessages.push(message);
          return message;
        },
      },
      lineContactModel: {
        findOrCreateLineContact: async () => ({
          id: 55n,
          isVerified,
          customerProfile,
        }),
      },
      conversationModel: {
        findOrCreateOpenConversation: async () => ({
          id: 66n,
          caseNumber: "CC-TEXT",
          conversationMode: "AI",
        }),
        updateConversationLastMessageAt: async (conversationId) => {
          calls.lastMessageUpdates.push(conversationId);
        },
      },
    },
    lineService: {
      displayLoadingAnimation: async (lineUserId, loadingSeconds) => {
        calls.loadingAnimations.push({ lineUserId, loadingSeconds });
      },
      replyTextMessage: async (replyToken, body) => {
        calls.repliedMessages.push({ replyToken, body });
      },
      pushTextMessage: async (lineUserId, body) => {
        calls.pushedMessages.push({ lineUserId, body });
      },
      pushMessages: async (lineUserId, messages) => {
        calls.pushedMessages.push({ lineUserId, messages });
      },
    },
    customerIntentService: {
      requiresVerification: async () => needsVerification,
    },
    getpayService: {
      fetchGetpayByCitizenId: async (citizenId) => {
        calls.getpayRequests.push(citizenId);
        return getpayData || {
          found: false,
          raw: null,
          osBalance: null,
          formattedOsBalance: null,
        };
      },
    },
    aiConversationService: {
      processAiResponse: async (payload) => {
        calls.processAiResponses.push(payload);
        return {
          replied: true,
        };
      },
    },
  };
}

test("AI mode response calls Ollama and sends LINE push", async () => {
  const deps = createAiDeps({
    history: [
      {
        direction: "INBOUND",
        senderType: "CUSTOMER",
        body: "เปิดให้บริการกี่โมง",
      },
    ],
  });

  const result = await processAiResponse({
    conversation: { id: 1n, conversationMode: "AI" },
    lineUserId: "U1",
    lineContact: { isVerified: true },
    messageText: "เปิดให้บริการกี่โมง",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(deps.calls.chatCalled, true);
  assert.deepEqual(deps.calls.loadingAnimations, [
    {
      lineUserId: "U1",
      loadingSeconds: 10,
    },
  ]);
  assert.deepEqual(deps.calls.historyRequests, [
    {
      conversationId: 1n,
      limit: 8,
    },
  ]);
  assert.deepEqual(deps.calls.pushedMessages, [
    {
      lineUserId: "U1",
      body: "สวัสดีค่ะ ยินดีให้บริการ",
    },
  ]);
});

test("customer greeting uses CCare template without calling Ollama", async () => {
  let chatCalled = false;
  const deps = createAiDeps({
    chat: async () => {
      chatCalled = true;
      return "should not be used";
    },
  });

  const result = await processAiResponse({
    conversation: { id: 8n, conversationMode: "AI" },
    lineUserId: "U8",
    lineContact: { isVerified: true },
    messageText: "สวัสดี",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.template, "greeting");
  assert.equal(chatCalled, false);
  assert.equal(deps.calls.savedAiMessages[0].body.includes("น้อง CCare"), true);
  assert.equal(deps.calls.pushedMessages[0].body.includes("ผู้ช่วย AI"), true);
});

test("balance inquiry without verified data asks for an identifier without calling Ollama", async () => {
  let chatCalled = false;
  const deps = createAiDeps({
    chat: async () => {
      chatCalled = true;
      return "should not be used";
    },
  });

  const result = await processAiResponse({
    conversation: { id: 9n, conversationMode: "AI" },
    lineUserId: "U9",
    lineContact: { isVerified: true },
    messageText: "สอบถามยอดหน่อย",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.template, "balance_inquiry");
  assert.equal(chatCalled, false);
  assert.equal(deps.calls.savedAiMessages[0].body.includes("เลขบัตรประชาชน"), true);
  assert.equal(deps.calls.pushedMessages[0].body.includes("น้อง CCare"), true);
});

test("AI response with Chinese text is retried and rewritten in Thai", async () => {
  const responses = ["请提供合同号", "รบกวนแจ้งเลขที่สัญญาเพื่อให้น้อง CCare ตรวจสอบให้ค่ะ"];
  const deps = createAiDeps({
    chat: async () => responses.shift(),
  });

  const result = await processAiResponse({
    conversation: { id: 10n, conversationMode: "AI" },
    lineUserId: "U10",
    lineContact: { isVerified: true },
    messageText: "ขอรายละเอียด",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(responses.length, 0);
  assert.equal(
    deps.calls.savedAiMessages[0].body,
    "รบกวนแจ้งเลขที่สัญญาเพื่อให้น้อง CCare ตรวจสอบให้ค่ะ"
  );
});

test("bad AI availability disclaimer is excluded from future AI history", () => {
  const messages = buildChatMessages({
    lineContact: { isVerified: true },
    verifiedApiData: null,
    history: [
      {
        direction: "INBOUND",
        senderType: "CUSTOMER",
        body: "ดี มีคนอยู่ไหม",
      },
      {
        direction: "OUTBOUND",
        senderType: "AI",
        body: "ขออธิบายก่อนนะคะ ฉันไม่สามารถตอบคำถามเกี่ยวกับพนักงานหรือสถานะการทำงานของพวกเขาได้โดยตรง",
      },
    ],
  });

  assert.equal(messages.some((message) => message.content.includes("ฉันไม่สามารถตอบคำถามเกี่ยวกับพนักงาน")), false);
  assert.equal(messages.some((message) => message.content === "ดี มีคนอยู่ไหม"), true);
});

test("HUMAN mode does not call Ollama", async () => {
  let chatCalled = false;
  const deps = createAiDeps({
    chat: async () => {
      chatCalled = true;
      return "should not be used";
    },
  });

  const result = await processAiResponse({
    conversation: { id: 1n, conversationMode: "HUMAN" },
    lineUserId: "U1",
    lineContact: { isVerified: true },
    messageText: "ขอรายละเอียด",
    dependencies: deps,
  });

  assert.equal(result.skipped, true);
  assert.equal(chatCalled, false);
  assert.equal(deps.calls.savedAiMessages.length, 0);
});

test("Ollama timeout or error keeps conversation in AI mode and sends fallback", async () => {
  const deps = createAiDeps({
    chat: async () => {
      const error = new Error("Ollama request timed out");
      error.statusCode = 504;
      throw error;
    },
  });

  const result = await processAiResponse({
    conversation: { id: 1n, conversationMode: "AI" },
    lineUserId: "U1",
    lineContact: { isVerified: true },
    messageText: "ขอข้อมูลทั่วไป",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.template, "ai_error");
  assert.equal(deps.calls.modeUpdates.length, 0);
  assert.equal(deps.calls.pushedMessages[0].body.includes("น้อง CCare"), true);
});

test("duplicate LINE webhook event does not store or call AI", async () => {
  let lineContactCalled = false;
  let aiCalled = false;

  const result = await handleCustomerTextEvent({
    lineUserId: "U1",
    replyToken: "reply-token",
    lineEventId: "event-1",
    lineMessageId: "message-1",
    messageText: "hello",
    dependencies: {
      models: {
        messageModel: {
          checkDuplicateLineEvent: async () => true,
        },
        lineContactModel: {
          findOrCreateLineContact: async () => {
            lineContactCalled = true;
            return null;
          },
        },
        conversationModel: {},
      },
      aiConversationService: {
        processAiResponse: async () => {
          aiCalled = true;
        },
      },
    },
  });

  assert.equal(result.duplicate, true);
  assert.equal(lineContactCalled, false);
  assert.equal(aiCalled, false);
});

test("unverified customer asking private account info receives verification link", async () => {
  const deps = createTextEventDeps({
    isVerified: false,
    needsVerification: true,
  });

  const result = await handleCustomerTextEvent({
    lineUserId: "U-unverified",
    replyToken: "reply-token",
    lineEventId: "event-private",
    lineMessageId: "message-private",
    messageText: "ขอใบเสร็จชำระเงินหน่อย",
    dependencies: deps,
  });

  assert.equal(result.registrationRequired, true);
  assert.equal(deps.calls.inboundMessages[0].body, "ขอใบเสร็จชำระเงินหน่อย");
  assert.equal(deps.calls.repliedMessages[0].body.includes("ยืนยันตัวตน"), true);
  assert.equal(deps.calls.processAiResponses.length, 0);
});

test("unverified customer general message is handled by AI without forcing verification", async () => {
  const deps = createTextEventDeps({
    isVerified: false,
    needsVerification: false,
  });

  const result = await handleCustomerTextEvent({
    lineUserId: "U-unverified",
    replyToken: "reply-token",
    lineEventId: "event-general",
    lineMessageId: "message-general",
    messageText: "ดี มีคนอยู่ไหม",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(deps.calls.repliedMessages.length, 0);
  assert.equal(deps.calls.processAiResponses.length, 1);
  assert.equal(deps.calls.processAiResponses[0].lineContact.isVerified, false);
});

test("verified customer asking balance receives Osballance from getpay API", async () => {
  const deps = createTextEventDeps({
    isVerified: true,
    needsVerification: true,
    customerProfile: {
      citizenId: "1234567890123",
    },
    getpayData: {
      found: true,
      raw: { Osballance: "25750.00" },
      osBalance: "25750.00",
      formattedOsBalance: "25,750.00",
    },
  });

  const result = await handleCustomerTextEvent({
    lineUserId: "U-verified",
    replyToken: "reply-token",
    lineEventId: "event-balance",
    lineMessageId: "message-balance",
    messageText: "เช็กยอดให้หน่อย",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.template, "getpay_direct_reply");
  assert.deepEqual(deps.calls.getpayRequests, ["1234567890123"]);
  assert.equal(
    deps.calls.pushedMessages[0].body,
    "ยอดค้างชำระปัจจุบันคือ 25,750.00 บาทค่ะ"
  );
  assert.equal(deps.calls.processAiResponses.length, 0);
});

test("verified customer with multiple contracts selects a contract before balance reply", async () => {
  const deps = createTextEventDeps({
    isVerified: true,
    needsVerification: true,
    customerProfile: {
      citizenId: "1234567890123",
    },
    getpayData: {
      found: true,
      raw: [],
      records: [
        {
          CustomerID: "C001",
          TBuyFromName: "Loan A",
          Osballance: "1200.00",
        },
        {
          CustomerID: "C002",
          TBuyFromName: "Loan B",
          Osballance: "3400.00",
        },
      ],
    },
  });

  const selectionResult = await handleCustomerTextEvent({
    lineUserId: "U-multi-balance",
    replyToken: "reply-token",
    lineEventId: "event-balance-multi",
    lineMessageId: "message-balance-multi",
    messageText: "balance",
    dependencies: deps,
  });

  assert.equal(selectionResult.replied, true);
  assert.equal(selectionResult.template, "balance_contract_selection");
  assert.equal(deps.calls.pushedMessages[0].messages.length, 2);
  assert.equal(deps.calls.pushedMessages[0].messages[1].type, "flex");

  const selectedResult = await handleCustomerTextEvent({
    lineUserId: "U-multi-balance",
    replyToken: "reply-token-2",
    lineEventId: "event-balance-selected",
    lineMessageId: "message-balance-selected",
    messageText: "C002",
    dependencies: deps,
  });

  assert.equal(selectedResult.replied, true);
  assert.equal(selectedResult.template, "balance_selected_contract");
  assert.equal(deps.calls.pushedMessages[1].body.includes("C002"), true);
  assert.equal(deps.calls.pushedMessages[1].body.includes("3,400.00"), true);
  assert.equal(deps.calls.processAiResponses.length, 0);
});

test("verified customer asking payment QR receives getpay payment link", async () => {
  const deps = createTextEventDeps({
    isVerified: true,
    needsVerification: true,
    customerProfile: {
      citizenId: "1234567890123",
    },
    getpayData: {
      found: true,
      raw: { Osballance: "25750.00", PaymentUrl: "https://pay.example/abc" },
      osBalance: "25750.00",
      formattedOsBalance: "25,750.00",
      paymentUrl: "https://pay.example/abc",
    },
  });

  const result = await handleCustomerTextEvent({
    lineUserId: "U-verified",
    replyToken: "reply-token",
    lineEventId: "event-qr",
    lineMessageId: "message-qr",
    messageText: "ขอคิวอาร์โค้ดเพื่อจ่ายเงินหน่อย",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.template, "getpay_direct_reply");
  assert.deepEqual(deps.calls.getpayRequests, ["1234567890123"]);
  assert.equal(deps.calls.pushedMessages[0].body.includes("https://pay.example/abc"), true);
  assert.equal(deps.calls.processAiResponses.length, 0);
});

test("verified customer with multiple contracts gets a contract selector before payment QR", async () => {
  const deps = createTextEventDeps({
    isVerified: true,
    needsVerification: true,
    customerProfile: {
      citizenId: "1234567890123",
    },
    getpayData: {
      found: true,
      raw: [],
      records: [
        {
          CustomerID: "C001",
          TBuyFromName: "Loan A",
          Osballance: "1200.00",
          PaymentUrl: "https://pay.example/C001",
        },
        {
          CustomerID: "C002",
          TBuyFromName: "Loan B",
          Osballance: "3400.00",
          PaymentUrl: "https://pay.example/C002",
        },
      ],
    },
  });

  const selectionResult = await handleCustomerTextEvent({
    lineUserId: "U-multi-contract",
    replyToken: "reply-token",
    lineEventId: "event-qr-multi",
    lineMessageId: "message-qr-multi",
    messageText: "qr",
    dependencies: deps,
  });

  assert.equal(selectionResult.replied, true);
  assert.equal(selectionResult.template, "payment_qr_contract_selection");
  assert.deepEqual(deps.calls.getpayRequests, ["1234567890123"]);
  assert.equal(deps.calls.pushedMessages[0].messages.length, 2);
  assert.equal(deps.calls.pushedMessages[0].messages[1].type, "flex");
  assert.equal(
    deps.calls.pushedMessages[0].messages[1].contents.contents.length,
    2
  );

  const selectedResult = await handleCustomerTextEvent({
    lineUserId: "U-multi-contract",
    replyToken: "reply-token-2",
    lineEventId: "event-qr-selected",
    lineMessageId: "message-qr-selected",
    messageText: "C002",
    dependencies: deps,
  });

  assert.equal(selectedResult.replied, true);
  assert.equal(selectedResult.template, "payment_qr_selected_contract");
  assert.equal(
    deps.calls.pushedMessages[1].body.includes("https://pay.example/C002"),
    true
  );
  assert.equal(deps.calls.processAiResponses.length, 0);
});

test("verified customer asking receipt receives missing receipt message when API has no receipt field", async () => {
  const deps = createTextEventDeps({
    isVerified: true,
    needsVerification: true,
    customerProfile: {
      citizenId: "1234567890123",
    },
    getpayData: {
      found: true,
      raw: { Osballance: "25750.00" },
      osBalance: "25750.00",
      formattedOsBalance: "25,750.00",
    },
  });

  const result = await handleCustomerTextEvent({
    lineUserId: "U-verified",
    replyToken: "reply-token",
    lineEventId: "event-receipt",
    lineMessageId: "message-receipt",
    messageText: "ขอใบเสร็จชำระเงิน",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.template, "getpay_direct_reply");
  assert.equal(deps.calls.pushedMessages[0].body.includes("ยังไม่มีข้อมูลใบเสร็จ"), true);
  assert.equal(deps.calls.processAiResponses.length, 0);
});

test("LINE image classified as payment slip sends two business days response", async () => {
  const deps = createImageDeps({ imageType: "payment_slip" });

  const result = await handleCustomerImageEvent({
    lineUserId: "U-slip",
    replyToken: "reply-token",
    lineEventId: "event-slip",
    lineMessageId: "message-slip",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.imageType, "payment_slip");
  assert.deepEqual(deps.calls.loadingAnimations, [
    {
      lineUserId: "U-slip",
      loadingSeconds: 10,
    },
  ]);
  assert.equal(deps.calls.contentRequests[0], "message-slip");
  assert.equal(deps.calls.inboundMessages[0].body, "[รูปภาพ] ลูกค้าส่งรูปภาพ");
  assert.equal(
    deps.calls.pushedMessages[0].body,
    "ขอบคุณค่ะ ระบบได้รับหลักฐานการชำระเงินแล้ว ยอดชำระจะมีผลภายใน 2 วันทำการ"
  );
});

test("unverified LINE image classified as payment slip does not request verification", async () => {
  const deps = createImageDeps({
    imageType: "payment_slip",
    isVerified: false,
  });

  const result = await handleCustomerImageEvent({
    lineUserId: "U-slip-unverified",
    replyToken: "reply-token",
    lineEventId: "event-slip-unverified",
    lineMessageId: "message-slip-unverified",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.registrationRequired, undefined);
  assert.equal(result.imageType, "payment_slip");
  assert.equal(deps.calls.repliedMessages?.length || 0, 0);
  assert.equal(
    deps.calls.pushedMessages[0].body,
    "ขอบคุณค่ะ ระบบได้รับหลักฐานการชำระเงินแล้ว ยอดชำระจะมีผลภายใน 2 วันทำการ"
  );
});

test("LINE image not classified as payment slip asks what help is needed", async () => {
  const deps = createImageDeps({ imageType: "unknown_image" });

  const result = await handleCustomerImageEvent({
    lineUserId: "U-image",
    replyToken: "reply-token",
    lineEventId: "event-image",
    lineMessageId: "message-image",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.imageType, "unknown_image");
  assert.equal(
    deps.calls.pushedMessages[0].body,
    "ได้รับรูปภาพแล้วค่ะ รบกวนแจ้งเพิ่มเติมว่าต้องการให้น้อง CCare ช่วยเหลือด้านใด"
  );
});

test("short text before image is canceled so the slip gets a single reply", async () => {
  const calls = {
    textEvents: [],
    imageEvents: [],
  };

  processWebhookEvents(
    [
      {
        type: "message",
        webhookEventId: "event-text-before-image",
        replyToken: "reply-text",
        source: { userId: "U-text-image" },
        message: {
          type: "text",
          id: "message-text-before-image",
          text: "ส่งแล้ว",
        },
      },
      {
        type: "message",
        webhookEventId: "event-image-after-text",
        replyToken: "reply-image",
        source: { userId: "U-text-image" },
        message: {
          type: "image",
          id: "message-image-after-text",
        },
      },
    ],
    {
      textImageWaitMs: 20,
      handleCustomerTextEvent: async (payload) => {
        calls.textEvents.push(payload);
      },
      handleCustomerImageEvent: async (payload) => {
        calls.imageEvents.push(payload);
        return {
          imageType: "payment_slip",
        };
      },
      logger: {
        info: () => {},
        error: () => {},
      },
    }
  );

  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.equal(calls.textEvents.length, 0);
  assert.equal(calls.imageEvents.length, 1);
});

test("nearby customer text messages are merged before AI handling", async () => {
  const calls = {
    textEvents: [],
  };

  processWebhookEvents(
    [
      {
        type: "message",
        webhookEventId: "event-burst-1",
        replyToken: "reply-burst-1",
        source: { userId: "U-burst" },
        message: {
          type: "text",
          id: "message-burst-1",
          text: "please check this contract",
        },
      },
      {
        type: "message",
        webhookEventId: "event-burst-2",
        replyToken: "reply-burst-2",
        source: { userId: "U-burst" },
        message: {
          type: "text",
          id: "message-burst-2",
          text: "how much do I need to pay",
        },
      },
    ],
    {
      textBurstWaitMs: 20,
      handleCustomerTextEvent: async (payload) => {
        calls.textEvents.push(payload);
      },
      logger: {
        info: () => {},
        error: () => {},
      },
    }
  );

  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.equal(calls.textEvents.length, 1);
  assert.equal(
    calls.textEvents[0].messageText,
    "please check this contract\nhow much do I need to pay"
  );
  assert.equal(calls.textEvents[0].lineEventId, "event-burst-2");
  assert.equal(calls.textEvents[0].lineMessageId, "message-burst-2");
});

test("recent payment intent makes a low-score image more likely to be treated as a slip", async () => {
  const deps = createImageDeps({
    imageType: "unknown_image",
    slipScore: 1,
    confidence: "low",
  });

  processWebhookEvents(
    [
      {
        type: "message",
        webhookEventId: "event-payment-intent-text",
        replyToken: "reply-payment-intent-text",
        source: { userId: "U-payment-context" },
        message: {
          type: "text",
          id: "message-payment-intent-text",
          text: "qr code",
        },
      },
      {
        type: "message",
        webhookEventId: "event-payment-intent-image",
        replyToken: "reply-payment-intent-image",
        source: { userId: "U-payment-context" },
        message: {
          type: "image",
          id: "message-payment-intent-image",
        },
      },
    ],
    {
      textBurstWaitMs: 100,
      handleCustomerTextEvent: async () => {},
      handleCustomerImageEvent: (payload) =>
        handleCustomerImageEvent({
          ...payload,
          dependencies: deps,
        }),
      logger: {
        info: () => {},
        error: () => {},
      },
    }
  );

  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.equal(deps.calls.outboundMessages.length, 1);
  assert.equal(deps.calls.pushedMessages[0].body, deps.calls.outboundMessages[0].body);
  assert.match(deps.calls.pushedMessages[0].body, /2/);
});

test("soft follow-up text after slip reply is skipped", async () => {
  const calls = {
    textEvents: [],
    imageEvents: [],
  };

  processWebhookEvents(
    [
      {
        type: "message",
        webhookEventId: "event-image-before-text",
        replyToken: "reply-image",
        source: { userId: "U-image-text" },
        message: {
          type: "image",
          id: "message-image-before-text",
        },
      },
      {
        type: "message",
        webhookEventId: "event-text-after-image",
        replyToken: "reply-text",
        source: { userId: "U-image-text" },
        message: {
          type: "text",
          id: "message-text-after-image",
          text: "เรียบร้อยค่ะ",
        },
      },
    ],
    {
      textImageWaitMs: 20,
      handleCustomerTextEvent: async (payload) => {
        calls.textEvents.push(payload);
      },
      handleCustomerImageEvent: async (payload) => {
        calls.imageEvents.push(payload);
        return {
          imageType: "payment_slip",
        };
      },
      logger: {
        info: () => {},
        error: () => {},
      },
    }
  );

  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.equal(calls.imageEvents.length, 1);
  assert.equal(calls.textEvents.length, 0);
});

test("customer human-agent free text stays in AI mode and asks customer to use contact menu", async () => {
  const deps = createAiDeps();

  const result = await processAiResponse({
    conversation: { id: 1n, conversationMode: "AI" },
    lineUserId: "U1",
    lineContact: { isVerified: true },
    messageText: "human",
    dependencies: deps,
  });

  assert.equal(result.replied, true);
  assert.equal(result.template, "human_request_guidance");
  assert.equal(deps.calls.modeUpdates.length, 0);
  assert.equal(deps.calls.savedAiMessages[0].body.includes("ติดต่อเจ้าหน้าที่"), true);
  assert.equal(deps.calls.pushedMessages[0].body.includes("เปิดเคส"), true);
});

test("AI message persistence stores the Ollama response as an AI outbound message", async () => {
  const deps = createAiDeps({
    chat: async () => "ตอบจากข้อมูลทั่วไปค่ะ",
  });

  await processAiResponse({
    conversation: { id: 7n, conversationMode: "AI" },
    lineUserId: "U7",
    lineContact: { isVerified: true },
    messageText: "สอบถามข้อมูลทั่วไป",
    dependencies: deps,
  });

  assert.deepEqual(deps.calls.savedAiMessages, [
    {
      id: "1",
      conversationId: "7",
      direction: "OUTBOUND",
      senderType: "AI",
      body: "ตอบจากข้อมูลทั่วไปค่ะ",
    },
  ]);
});

test("system prompt blocks invented customer-specific data without API data", () => {
  const prompt = buildSystemPrompt({
    lineContact: { isVerified: true },
    verifiedApiData: null,
  });

  assert.match(prompt, /ห้ามแต่งข้อมูลลูกค้า/);
  assert.match(prompt, /verifiedApiData: ไม่มีข้อมูลเฉพาะลูกค้าที่ตรวจสอบแล้ว/);
});
