const { getPrisma } = require("../config/db");

function serializeMessage(message) {
  return {
    id: message.id.toString(),
    conversationId: message.conversationId.toString(),
    direction: message.direction,
    senderType: message.senderType,
    body: message.body,
    lineMessageId: message.lineMessageId,
    lineEventId: message.lineEventId,
    sentByUserId: message.sentByUserId,
    sentByUserName: message.sentByUserName,
    createdAt: message.createdAt,
  };
}

async function checkDuplicateLineEvent({ lineEventId, lineMessageId }) {
  const prisma = getPrisma();
  const conditions = [];

  if (lineEventId) {
    conditions.push({ lineEventId });
  }

  if (lineMessageId) {
    conditions.push({ lineMessageId });
  }

  if (conditions.length === 0) {
    return false;
  }

  const existingMessage = await prisma.message.findFirst({
    where: {
      OR: conditions,
    },
    select: {
      id: true,
    },
  });

  return Boolean(existingMessage);
}

async function saveInboundMessage({
  conversationId,
  body,
  lineMessageId,
  lineEventId,
}) {
  const prisma = getPrisma();

  const message = await prisma.message.create({
    data: {
      conversationId,
      direction: "INBOUND",
      senderType: "CUSTOMER",
      body,
      lineMessageId,
      lineEventId,
    },
  });

  return serializeMessage(message);
}

function isUniqueConstraintError(error) {
  return (
    error?.code === "P2002" ||
    /unique/i.test(String(error?.message || "")) ||
    /duplicate/i.test(String(error?.message || ""))
  );
}

async function saveInboundMessageIfNew({
  conversationId,
  body,
  lineMessageId,
  lineEventId,
}) {
  if (await checkDuplicateLineEvent({ lineEventId, lineMessageId })) {
    return {
      created: false,
      message: null,
    };
  }

  try {
    const message = await saveInboundMessage({
      conversationId,
      body,
      lineMessageId,
      lineEventId,
    });

    return {
      created: true,
      message,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        created: false,
        message: null,
      };
    }

    throw error;
  }
}

async function saveOutboundMessage({ conversationId, body, sentByUserId, sentByUserName }) {
  const prisma = getPrisma();

  const message = await prisma.message.create({
    data: {
      conversationId,
      direction: "OUTBOUND",
      senderType: "AGENT",
      body,
      sentByUserId,
      sentByUserName,
    },
  });

  return serializeMessage(message);
}

async function saveAiOutboundMessage({ conversationId, body }) {
  const prisma = getPrisma();

  const message = await prisma.message.create({
    data: {
      conversationId,
      direction: "OUTBOUND",
      senderType: "AI",
      body,
    },
  });

  return serializeMessage(message);
}

async function findLatestMessagesByConversationId(conversationId, limit = 20) {
  const prisma = getPrisma();
  const take = Math.min(Math.max(Number(limit) || 20, 1), 20);

  const messages = await prisma.message.findMany({
    where: {
      conversationId,
    },
    orderBy: {
      createdAt: "desc",
    },
    take,
  });

  return messages.reverse().map(serializeMessage);
}

async function findMessagesByLineUserId(lineUserId) {
  const prisma = getPrisma();

  const messages = await prisma.message.findMany({
    where: {
      conversation: {
        lineContact: {
          lineUserId,
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  return messages.map(serializeMessage);
}

async function findMessagesByConversationId(conversationId) {
  const prisma = getPrisma();

  const messages = await prisma.message.findMany({
    where: {
      conversationId,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  return messages.map(serializeMessage);
}

module.exports = {
  checkDuplicateLineEvent,
  findLatestMessagesByConversationId,
  findMessagesByConversationId,
  findMessagesByLineUserId,
  saveAiOutboundMessage,
  saveInboundMessage,
  saveInboundMessageIfNew,
  saveOutboundMessage,
};

// Keep SQL case metadata, but route every message read/write to one store.
for (const name of Object.keys(module.exports)) {
  const legacy = module.exports[name];
  module.exports[name] = (...args) => process.env.CHAT_CENTER_ENABLED === 'true'
    ? require('../services/center-line-messages')[name](...args) : legacy(...args);
}
