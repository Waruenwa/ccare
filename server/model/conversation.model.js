const { getPrisma } = require("../config/db");

function serializeLineCustomer(lineContact) {
  const customerProfile = lineContact.customerProfile;
  const contracts = customerProfile?.contracts || [];
  const guarantors = customerProfile?.guarantors || [];

  return {
    lineUserId: lineContact.lineUserId,
    lineDisplayName: lineContact.displayName || "LINE User",
    pictureUrl: lineContact.pictureUrl,
    isVerified: lineContact.isVerified,
    citizenIdLast4: lineContact.citizenIdLast4,
    phoneLast4: lineContact.phoneLast4,
    verifiedAt: lineContact.verifiedAt,
    profile: customerProfile
      ? {
          id: customerProfile.id.toString(),
          citizenId: customerProfile.citizenId,
          firstName: customerProfile.firstName,
          lastName: customerProfile.lastName,
          fullName: `${customerProfile.firstName} ${customerProfile.lastName}`,
          phoneNumber: customerProfile.phoneNumber,
          email: customerProfile.email,
          companyName: customerProfile.companyName,
          customerIds: contracts
            .map((contract) => contract.contractNumber)
            .filter(Boolean),
          address: customerProfile.address,
          contractCount: contracts.length,
          hasMultipleContracts: contracts.length > 1,
          contracts: contracts.map((contract) => ({
            id: contract.id.toString(),
            contractNumber: contract.contractNumber,
            companyName: contract.companyName,
            status: contract.status,
          })),
          hasGuarantor: guarantors.length > 0,
          guarantors: guarantors.map((guarantor) => ({
            id: guarantor.id.toString(),
            contractId: guarantor.contractId?.toString() || null,
            fullName: guarantor.fullName,
            citizenId: guarantor.citizenId,
            phoneNumber: guarantor.phoneNumber,
            relationship: guarantor.relationship,
            age: guarantor.age,
            address: guarantor.address,
            companyName: guarantor.companyName,
          })),
        }
      : null,
  };
}

function serializeConversation(conversation) {
  const latestMessage = conversation.messages?.[0] || null;

  return {
    conversationId: conversation.id.toString(),
    caseNumber: conversation.caseNumber,
    lineUserId: conversation.lineContact.lineUserId,
    displayName: conversation.lineContact.displayName || "LINE User",
    topic: conversation.topic,
    status: conversation.status,
    conversationMode: conversation.conversationMode || "AI",
    assignedUserId: conversation.assignedUserId,
    assignedUserName: conversation.assignedUserName,
    assignedAt: conversation.assignedAt,
    collectorUserId: conversation.collectorUserId,
    collectorUserName: conversation.collectorUserName,
    collectorStatus: conversation.collectorStatus,
    collectorNote: conversation.collectorNote,
    collectorResult: conversation.collectorResult,
    collectorAssignedAt: conversation.collectorAssignedAt,
    collectorCompletedAt: conversation.collectorCompletedAt,
    satisfactionRating: conversation.satisfactionRating,
    satisfactionComment: conversation.satisfactionComment,
    satisfactionRatedAt: conversation.satisfactionRatedAt,
    lastMessageAt: conversation.lastMessageAt,
    createdAt: conversation.createdAt,
    closedAt: conversation.closedAt,
    lastMessagePreview: latestMessage ? latestMessage.body : null,
    lastMessageDirection: latestMessage ? latestMessage.direction : null,
    lastMessageCreatedAt: latestMessage ? latestMessage.createdAt : null,
    customer: serializeLineCustomer(conversation.lineContact),
  };
}

function buildCaseNumber(conversation) {
  const date = conversation.createdAt || new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const id = conversation.id.toString().padStart(6, "0");

  return `CC-${year}${month}${day}-${id}`;
}

async function ensureCaseNumber(conversation) {
  if (conversation.caseNumber) {
    return conversation;
  }

  const prisma = getPrisma();

  return prisma.conversation.update({
    where: {
      id: conversation.id,
    },
    data: {
      caseNumber: buildCaseNumber(conversation),
    },
  });
}

async function findOrCreateOpenConversation(lineContactId, options = {}) {
  const prisma = getPrisma();
  const topic = typeof options.topic === "string" ? options.topic.trim() : "";
  const conversationMode = normalizeConversationMode(options.conversationMode);

  const existingConversation = await prisma.conversation.findFirst({
    where: {
      lineContactId,
      status: "OPEN",
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (existingConversation) {
    let conversation = existingConversation;

    if (topic && !conversation.topic) {
      conversation = await prisma.conversation.update({
        where: {
          id: conversation.id,
        },
        data: {
          topic,
          ...(conversationMode ? { conversationMode } : {}),
        },
      });
    } else if (conversationMode && conversation.conversationMode !== conversationMode) {
      conversation = await prisma.conversation.update({
        where: {
          id: conversation.id,
        },
        data: {
          conversationMode,
        },
      });
    }

    return ensureCaseNumber(conversation);
  }

  const conversation = await prisma.conversation.create({
    data: {
      lineContactId,
      channel: "LINE",
      topic: topic || null,
      status: "OPEN",
      ...(conversationMode ? { conversationMode } : {}),
    },
  });

  return ensureCaseNumber(conversation);
}

function normalizeConversationMode(mode) {
  const normalized = String(mode || "").trim().toUpperCase();

  if (normalized === "AI" || normalized === "HUMAN") {
    return normalized;
  }

  return "";
}

async function findOpenConversationByLineUserId(lineUserId) {
  const prisma = getPrisma();

  return prisma.conversation.findFirst({
    where: {
      status: "OPEN",
      lineContact: {
        lineUserId,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      lineContact: {
        include: {
          customerProfile: {
            include: {
              contracts: {
                orderBy: {
                  createdAt: "desc",
                },
              },
              guarantors: {
                orderBy: {
                  createdAt: "desc",
                },
              },
            },
          },
        },
      },
    },
  });
}

async function findLatestConversationByLineUserId(lineUserId) {
  const prisma = getPrisma();

  return prisma.conversation.findFirst({
    where: {
      lineContact: {
        lineUserId,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      lineContact: {
        include: {
          customerProfile: {
            include: {
              contracts: {
                orderBy: {
                  createdAt: "desc",
                },
              },
              guarantors: {
                orderBy: {
                  createdAt: "desc",
                },
              },
            },
          },
        },
      },
    },
  });
}

async function findConversationById(conversationId) {
  const prisma = getPrisma();

  return prisma.conversation.findUnique({
    where: {
      id: conversationId,
    },
    include: {
      lineContact: {
        include: {
          customerProfile: {
            include: {
              contracts: {
                orderBy: {
                  createdAt: "desc",
                },
              },
              guarantors: {
                orderBy: {
                  createdAt: "desc",
                },
              },
            },
          },
        },
      },
    },
  });
}

async function updateConversationLastMessageAt(conversationId) {
  const prisma = getPrisma();

  return prisma.conversation.update({
    where: { id: conversationId },
    data: {
      lastMessageAt: new Date(),
    },
  });
}

async function updateConversationModeById(conversationId, conversationMode) {
  const prisma = getPrisma();
  const normalizedMode = normalizeConversationMode(conversationMode);

  if (!normalizedMode) {
    const error = new Error("conversationMode must be AI or HUMAN");
    error.statusCode = 400;
    throw error;
  }

  return prisma.conversation.update({
    where: { id: conversationId },
    data: {
      conversationMode: normalizedMode,
    },
    include: {
      lineContact: {
        include: {
          customerProfile: {
            include: {
              contracts: {
                orderBy: {
                  createdAt: "desc",
                },
              },
              guarantors: {
                orderBy: {
                  createdAt: "desc",
                },
              },
            },
          },
        },
      },
      messages: {
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
      },
    },
  });
}

function buildConversationWhere({ user, status, assigned }) {
  const where = {};
  const callCenterRole = String(user.role_ccare || user.Role_ccare || "").trim().toLowerCase();

  if (status) {
    where.status = status;
  }

  if (assigned === "me") {
    where.assignedUserId = user.id;
  }

  if (assigned === "unassigned") {
    where.assignedUserId = null;
    where.conversationMode = "HUMAN";
  }

  if (callCenterRole === "callcenter") {
    where.OR = [
      {
        assignedUserId: user.id,
      },
      {
        status: "OPEN",
        assignedUserId: null,
        conversationMode: "HUMAN",
      },
    ];
  }

  return where;
}

async function findConversations({ user, status, assigned }) {
  const prisma = getPrisma();

  const conversations = await prisma.conversation.findMany({
    where: buildConversationWhere({ user, status, assigned }),
    orderBy: {
      lastMessageAt: "desc",
    },
    include: {
      lineContact: {
        include: {
          customerProfile: {
            include: {
              contracts: {
                orderBy: {
                  createdAt: "desc",
                },
              },
              guarantors: {
                orderBy: {
                  createdAt: "desc",
                },
              },
            },
          },
        },
      },
      messages: {
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
      },
    },
  });

  return require('../services/chat-center.service').decorate(conversations.map(serializeConversation));
}

function getStartOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function canAcceptUnassignedWork(user) {
  const callCenterRole = String(user.role_ccare || user.Role_ccare || "").trim().toLowerCase();
  return callCenterRole === "callcenter";
}

async function getDashboardWork({ user }) {
  const prisma = getPrisma();
  const startOfToday = getStartOfToday();
  const include = {
    lineContact: {
      include: {
        customerProfile: {
          include: {
            contracts: {
              orderBy: {
                createdAt: "desc",
              },
            },
            guarantors: {
              orderBy: {
                createdAt: "desc",
              },
            },
          },
        },
      },
    },
    messages: {
      orderBy: {
        createdAt: "desc",
      },
      take: 1,
    },
  };

  const [myActiveRows, unassignedRows, closedTodayCount] = await Promise.all([
    prisma.conversation.findMany({
      where: {
        assignedUserId: user.id,
        status: {
          notIn: ["CLOSED", "RESOLVED"],
        },
      },
      orderBy: {
        lastMessageAt: "desc",
      },
      include,
    }),
    canAcceptUnassignedWork(user)
      ? prisma.conversation.findMany({
          where: {
            assignedUserId: null,
            status: "OPEN",
            conversationMode: "HUMAN",
          },
          orderBy: {
            lastMessageAt: "desc",
          },
          include,
        })
      : Promise.resolve([]),
    prisma.conversation.count({
      where: {
        assignedUserId: user.id,
        status: {
          in: ["CLOSED", "RESOLVED"],
        },
        closedAt: {
          gte: startOfToday,
        },
      },
    }),
  ]);

  const myActiveWork = (await require('../services/chat-center.service').decorate(myActiveRows.map(serializeConversation))).sort((left, right) => {
    const leftWaiting = left.lastMessageDirection === "INBOUND" ? 1 : 0;
    const rightWaiting = right.lastMessageDirection === "INBOUND" ? 1 : 0;

    if (leftWaiting !== rightWaiting) {
      return rightWaiting - leftWaiting;
    }

    return new Date(right.lastMessageAt).getTime() - new Date(left.lastMessageAt).getTime();
  });
  const unassignedWork = await require('../services/chat-center.service').decorate(unassignedRows.map(serializeConversation));
  const waitingForMe = myActiveWork.filter(
    (conversation) => conversation.lastMessageDirection === "INBOUND"
  ).length;
  const waitingForCustomer = myActiveWork.filter(
    (conversation) => conversation.lastMessageDirection === "OUTBOUND"
  ).length;

  return {
    generatedAt: new Date(),
    counts: {
      myOpenWork: myActiveWork.length,
      waitingForMe,
      waitingForCustomer,
      closedToday: closedTodayCount,
      unassignedWork: unassignedWork.length,
    },
    myActiveWork,
    unassignedWork,
  };
}

async function assignOpenConversationToUser(lineUserId, user) {
  const prisma = getPrisma();
  const conversation = await findOpenConversationByLineUserId(lineUserId);

  if (!conversation) {
    return null;
  }

  if (conversation.assignedUserId && conversation.assignedUserId !== user.id) {
    const error = new Error("Conversation is already assigned");
    error.statusCode = 409;
    throw error;
  }

  const claimed = await prisma.conversation.updateMany({
    where: {
      id: conversation.id, status: 'OPEN',
      OR: [{ assignedUserId: null }, { assignedUserId: user.id }],
    },
    data: {
      assignedUserId: user.id,
      assignedUserName: user.displayName || user.username,
      assignedAt: new Date(),
    },
  });
  if (!claimed.count) throw Object.assign(new Error('Conversation is already assigned or closed'), { statusCode: 409 });
  const updatedConversation = await prisma.conversation.findUnique({ where: { id: conversation.id }, include: buildConversationInclude() });

  return serializeConversation(updatedConversation);
}

function buildConversationInclude(takeMessages = 1) {
  return {
    lineContact: {
      include: {
        customerProfile: {
          include: {
            contracts: {
              orderBy: {
                createdAt: "desc",
              },
            },
            guarantors: {
              orderBy: {
                createdAt: "desc",
              },
            },
          },
        },
      },
    },
    messages: {
      orderBy: {
        createdAt: "desc",
      },
      take: takeMessages,
    },
  };
}

async function transferOpenConversationToCollector({
  lineUserId,
  collectorUserId,
  collectorUserName,
  collectorNote,
}) {
  const prisma = getPrisma();
  const conversation = await findOpenConversationByLineUserId(lineUserId);

  if (!conversation) {
    return null;
  }

  const updatedConversation = await prisma.conversation.update({
    where: {
      id: conversation.id,
    },
    data: {
      conversationMode: "HUMAN",
      collectorUserId,
      collectorUserName: collectorUserName || collectorUserId,
      collectorStatus: "PENDING",
      collectorNote: collectorNote || null,
      collectorResult: null,
      collectorAssignedAt: new Date(),
      collectorCompletedAt: null,
    },
    include: buildConversationInclude(),
  });

  return serializeConversation(updatedConversation);
}

async function findCollectorCases({ collectorUserId, status }) {
  const prisma = getPrisma();
  const normalizedStatus = String(status || "").trim().toUpperCase();
  const statusFilter = ["PENDING", "DONE"].includes(normalizedStatus)
    ? normalizedStatus
    : undefined;

  const conversations = await prisma.conversation.findMany({
    where: {
      collectorUserId,
      ...(statusFilter ? { collectorStatus: statusFilter } : {}),
      ...(statusFilter ? {} : { collectorStatus: { not: null } }),
    },
    orderBy: {
      lastMessageAt: "desc",
    },
    include: buildConversationInclude(),
  });

  return conversations.map(serializeConversation);
}

async function updateCollectorCase({
  conversationId,
  collectorUserId,
  collectorStatus,
  collectorNote,
  collectorResult,
}) {
  const prisma = getPrisma();
  const normalizedStatus = String(collectorStatus || "").trim().toUpperCase();

  if (!["PENDING", "DONE"].includes(normalizedStatus)) {
    const error = new Error("collectorStatus must be PENDING or DONE");
    error.statusCode = 400;
    throw error;
  }

  const conversation = await prisma.conversation.findUnique({
    where: {
      id: conversationId,
    },
  });

  if (!conversation || conversation.collectorUserId !== collectorUserId) {
    return null;
  }

  const updatedConversation = await prisma.conversation.update({
    where: {
      id: conversationId,
    },
    data: {
      collectorStatus: normalizedStatus,
      collectorNote: typeof collectorNote === "string" ? collectorNote.trim() || null : undefined,
      collectorResult: typeof collectorResult === "string" ? collectorResult.trim() || null : undefined,
      collectorCompletedAt: normalizedStatus === "DONE" ? new Date() : null,
    },
    include: buildConversationInclude(),
  });

  return serializeConversation(updatedConversation);
}

async function updateConversationStatusByLineUserId(lineUserId, status) {
  const prisma = getPrisma();
  const conversation = await findLatestConversationByLineUserId(lineUserId);

  if (!conversation) {
    return null;
  }

  const updatedConversation = await prisma.conversation.update({
    where: {
      id: conversation.id,
    },
    data: {
      status,
      closedAt: status === "CLOSED" ? new Date() : null,
    },
    include: {
      lineContact: {
        include: {
          customerProfile: {
            include: {
              contracts: {
                orderBy: {
                  createdAt: "desc",
                },
              },
              guarantors: {
                orderBy: {
                  createdAt: "desc",
                },
              },
            },
          },
        },
      },
      messages: {
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
      },
    },
  });

  return serializeConversation(updatedConversation);
}

async function recordSatisfactionRating({ lineUserId, caseNumber, rating, comment }) {
  const prisma = getPrisma();
  const normalizedCaseNumber = String(caseNumber || "").trim();
  const normalizedRating = Number(rating);

  if (![1, 2, 3].includes(normalizedRating)) {
    const error = new Error("rating must be 1, 2, or 3");
    error.statusCode = 400;
    throw error;
  }

  const conversation = await prisma.conversation.findFirst({
    where: {
      caseNumber: normalizedCaseNumber,
      lineContact: {
        lineUserId,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (!conversation) {
    return null;
  }

  return prisma.conversation.update({
    where: {
      id: conversation.id,
    },
    data: {
      satisfactionRating: normalizedRating,
      satisfactionComment: typeof comment === "string" ? comment.trim() || null : null,
      satisfactionRatedAt: new Date(),
    },
    include: buildConversationInclude(),
  });
}

async function updateConversationModeByLineUserId(lineUserId, conversationMode) {
  const conversation = await findLatestConversationByLineUserId(lineUserId);

  if (!conversation) {
    return null;
  }

  const updatedConversation = await updateConversationModeById(
    conversation.id,
    conversationMode
  );

  return serializeConversation(updatedConversation);
}

module.exports = {
  assignOpenConversationToUser,
  findCollectorCases,
  findConversationById,
  findConversations,
  findLatestConversationByLineUserId,
  findOrCreateOpenConversation,
  findOpenConversationByLineUserId,
  getDashboardWork,
  normalizeConversationMode,
  recordSatisfactionRating,
  transferOpenConversationToCollector,
  updateCollectorCase,
  updateConversationModeById,
  updateConversationModeByLineUserId,
  updateConversationStatusByLineUserId,
  updateConversationLastMessageAt,
};
