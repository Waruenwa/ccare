const conversationModel = require("../model/conversation.model");
const lineContactModel = require("../model/lineContact.model");
const messageModel = require("../model/message.model");
const { getPrisma } = require("../config/db");

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

function last4(value) {
  return digitsOnly(value).slice(-4);
}

function toNumber(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function formatMoney(value) {
  const amount = toNumber(value);

  if (amount === null) {
    return "";
  }

  return amount.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function toDateOnly(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return String(value).slice(0, 10);
}

function requireInternalLineToken(req) {
  const expectedToken = process.env.INTERNAL_LINE_API_TOKEN || "";

  if (!expectedToken) {
    return;
  }

  const token = req.get("x-internal-line-token") || "";

  if (token !== expectedToken) {
    throw createHttpError(401, "Invalid internal LINE API token");
  }
}

async function findCustomerProfileByCitizenId(citizenId) {
  const prisma = getPrisma();

  return prisma.customerProfile.findFirst({
    where: {
      citizenId,
    },
    include: {
      contracts: {
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });
}

function buildPublicCustomerDocument({ lineContact, customerProfile }) {
  const contracts = customerProfile.contracts || [];
  const now = new Date();

  return {
    lineUserId: lineContact.lineUserId,
    lineDisplayName: lineContact.displayName || "LINE User",
    pictureUrl: lineContact.pictureUrl || null,
    verified: true,
    verifiedAt: lineContact.verifiedAt || now,
    internalCustomerId: customerProfile.id.toString(),
    customer: {
      publicName: `${customerProfile.firstName || ""} ${customerProfile.lastName || ""}`.trim(),
      phoneLast4: lineContact.phoneLast4 || "",
      citizenIdLast4: lineContact.citizenIdLast4 || "",
      companyName: customerProfile.companyName || "",
    },
    contracts: contracts.map((contract) => ({
      contractNumber: contract.contractNumber,
      productName: contract.productName || "",
      companyName: contract.companyName || "",
      status: contract.status || "",
      outstandingBalance: toNumber(contract.outstandingBalance),
      outstandingBalanceText: formatMoney(contract.outstandingBalance),
      overdueAmount: toNumber(contract.overdueAmount),
      overdueAmountText: formatMoney(contract.overdueAmount),
      daysPastDue: contract.daysPastDue || 0,
      nextDueDate: toDateOnly(contract.nextDueDate),
      paymentUrl: "",
      receiptUrl: "",
    })),
    allowedForLine: [
      "lineDisplayName",
      "customer.publicName",
      "customer.phoneLast4",
      "customer.citizenIdLast4",
      "customer.companyName",
      "contracts.contractNumber",
      "contracts.productName",
      "contracts.companyName",
      "contracts.status",
      "contracts.outstandingBalance",
      "contracts.overdueAmount",
      "contracts.daysPastDue",
      "contracts.nextDueDate",
      "contracts.paymentUrl",
      "contracts.receiptUrl",
    ],
    blockedInternalFields: [
      "citizenId",
      "phoneNumber",
      "email",
      "address",
      "guarantors",
      "vehicles",
      "payments",
      "contactLogs",
      "internalNotes",
      "assignedUserId",
      "assignedUserName",
    ],
    source: {
      sqlServer: "customer_profiles",
      syncedAt: now,
    },
    updatedAt: now,
  };
}

async function verifyCustomer(req, res, next) {
  try {
    requireInternalLineToken(req);

    const lineProfile = req.body?.lineProfile || {};
    const draft = req.body?.draft || {};
    const lineUserId = normalizeText(lineProfile.lineUserId);
    const displayName = normalizeText(lineProfile.displayName) || "LINE User";
    const pictureUrl = normalizeText(lineProfile.pictureUrl);
    const citizenId = digitsOnly(draft.citizenId);
    const phoneNumber = digitsOnly(draft.phoneNumber);
    const firstName = normalizeText(draft.firstName);
    const lastName = normalizeText(draft.lastName);

    if (!lineUserId) {
      throw createHttpError(400, "lineProfile.lineUserId is required");
    }

    if (!/^\d{13}$/.test(citizenId)) {
      throw createHttpError(400, "Citizen ID must be 13 digits");
    }

    if (!/^\d{10}$/.test(phoneNumber)) {
      throw createHttpError(400, "Phone number must be 10 digits");
    }

    const customerProfile = await findCustomerProfileByCitizenId(citizenId);

    if (!customerProfile) {
      throw createHttpError(404, "Customer information was not found");
    }

    const lineContact = await lineContactModel.registerVerifiedLineContact({
      lineUserId,
      customerProfileId: customerProfile.id,
      displayName:
        [firstName, lastName].filter(Boolean).join(" ") ||
        `${customerProfile.firstName} ${customerProfile.lastName}`.trim() ||
        displayName,
      pictureUrl,
      citizenIdLast4: last4(citizenId),
      phoneLast4: last4(phoneNumber),
    });

    return res.status(200).json({
      customer: {
        lineUserId,
        displayName: lineContact.displayName || displayName,
        isVerified: true,
      },
      publicCustomer: buildPublicCustomerDocument({
        lineContact,
        customerProfile,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function createCase(req, res, next) {
  try {
    requireInternalLineToken(req);

    const lineUserId = normalizeText(req.body?.lineUserId);
    const topic = normalizeText(req.body?.topic) || "ติดต่อเจ้าหน้าที่";
    const inboundMessage = normalizeText(req.body?.message) || topic;

    if (!lineUserId) {
      throw createHttpError(400, "lineUserId is required");
    }

    const lineContact = await lineContactModel.findLineContactByLineUserId(
      lineUserId
    );

    if (!lineContact?.isVerified) {
      throw createHttpError(401, "Customer must verify before opening a case");
    }

    const conversation = await conversationModel.findOrCreateOpenConversation(
      lineContact.id,
      {
        topic,
        conversationMode: "HUMAN",
      }
    );

    if (process.env.CHAT_CENTER_ENABLED !== 'true') {
      await messageModel.saveInboundMessage({ conversationId: conversation.id, body: inboundMessage });
    } else {
      await require('../services/chat-center.service').syncLineCase({ ...conversation, lineUserId, displayName: lineContact.displayName });
    }
    await conversationModel.updateConversationLastMessageAt(conversation.id);

    return res.status(201).json({
      case: {
        conversationId: conversation.id.toString(),
        caseNumber: conversation.caseNumber,
        lineUserId,
        topic,
        status: conversation.status,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function getCaseStatus(req, res, next) {
  try {
    requireInternalLineToken(req);

    const lineUserId = normalizeText(req.body?.lineUserId);

    if (!lineUserId) {
      throw createHttpError(400, "lineUserId is required");
    }

    const conversation = await conversationModel.findOpenConversationByLineUserId(
      lineUserId
    );

    return res.status(200).json({
      case: conversation
        ? {
            conversationId: conversation.id.toString(),
            caseNumber: conversation.caseNumber,
            lineUserId,
            topic: conversation.topic,
            status: conversation.status,
            conversationMode: conversation.conversationMode || "AI",
            assignedUserId: conversation.assignedUserId || null,
            assignedUserName: conversation.assignedUserName || null,
          }
        : null,
    });
  } catch (error) {
    return next(error);
  }
}

async function saveInboundMessage(req, res, next) {
  try {
    requireInternalLineToken(req);

    const lineUserId = normalizeText(req.body?.lineUserId);
    const body = normalizeText(req.body?.message);
    const lineEventId = normalizeText(req.body?.lineEventId) || null;
    const lineMessageId = normalizeText(req.body?.lineMessageId) || null;

    if (!lineUserId) {
      throw createHttpError(400, "lineUserId is required");
    }

    if (!body) {
      throw createHttpError(400, "message is required");
    }

    const conversation = await conversationModel.findOpenConversationByLineUserId(
      lineUserId
    );

    if (!conversation) {
      throw createHttpError(404, "Open conversation not found");
    }

    const result = await messageModel.saveInboundMessageIfNew({
      conversationId: conversation.id,
      body,
      lineEventId,
      lineMessageId,
    });

    if (result.created || process.env.CHAT_CENTER_ENABLED === 'true') {
      await conversationModel.updateConversationLastMessageAt(conversation.id);
    }

    return res.status(200).json({
      created: result.created,
      message: result.message,
    });
  } catch (error) {
    return next(error);
  }
}

async function recordSatisfactionRating(req, res, next) {
  try {
    requireInternalLineToken(req);

    const lineUserId = normalizeText(req.body?.lineUserId);
    const caseNumber = normalizeText(req.body?.caseNumber);
    const rating = Number(req.body?.rating);
    const comment = normalizeText(req.body?.comment);

    if (!lineUserId) {
      throw createHttpError(400, "lineUserId is required");
    }

    if (!caseNumber) {
      throw createHttpError(400, "caseNumber is required");
    }

    if (![1, 2, 3].includes(rating)) {
      throw createHttpError(400, "rating must be 1, 2, or 3");
    }

    const conversation = await conversationModel.recordSatisfactionRating({
      lineUserId,
      caseNumber,
      rating,
      comment,
    });

    if (!conversation) {
      throw createHttpError(404, "Conversation not found");
    }

    return res.status(200).json({
      case: {
        conversationId: conversation.id.toString(),
        caseNumber: conversation.caseNumber,
        lineUserId,
        rating: conversation.satisfactionRating,
        ratedAt: conversation.satisfactionRatedAt,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createCase,
  getCaseStatus,
  recordSatisfactionRating,
  saveInboundMessage,
  verifyCustomer,
};
