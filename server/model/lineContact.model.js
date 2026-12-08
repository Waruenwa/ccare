const { getPrisma } = require("../config/db");

function serializeRegisteredCustomer(lineContact) {
  const customerProfile = lineContact.customerProfile;
  const contracts = customerProfile?.contracts || [];
  const guarantors = customerProfile?.guarantors || [];
  const conversations = lineContact.conversations || [];
  const latestConversation = conversations[0] || null;

  return {
    lineUserId: lineContact.lineUserId,
    lineDisplayName: lineContact.displayName || "LINE User",
    pictureUrl: lineContact.pictureUrl,
    isVerified: lineContact.isVerified,
    citizenIdLast4: lineContact.citizenIdLast4,
    phoneLast4: lineContact.phoneLast4,
    verifiedAt: lineContact.verifiedAt,
    createdAt: lineContact.createdAt,
    updatedAt: lineContact.updatedAt,
    latestContactAt:
      latestConversation?.lastMessageAt ||
      lineContact.verifiedAt ||
      lineContact.updatedAt ||
      lineContact.createdAt,
    conversationCount: conversations.length,
    openConversationCount: conversations.filter(
      (conversation) => conversation.status === "OPEN"
    ).length,
    conversationHistory: conversations.map((conversation) => {
      const lastMessage = conversation.messages?.[0] || null;

      return {
        conversationId: conversation.id.toString(),
        caseNumber: conversation.caseNumber,
        status: conversation.status,
        conversationMode: conversation.conversationMode || "AI",
        topic: conversation.topic,
        assignedUserId: conversation.assignedUserId,
        assignedUserName: conversation.assignedUserName,
        lastMessageAt: conversation.lastMessageAt,
        createdAt: conversation.createdAt,
        closedAt: conversation.closedAt,
        lastMessagePreview: lastMessage?.body || "",
        lastMessageDirection: lastMessage?.direction || null,
      };
    }),
    customer: customerProfile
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

async function findOrCreateLineContact(lineUserId) {
  const prisma = getPrisma();

  return prisma.lineContact.upsert({
    where: { lineUserId },
    update: {},
    create: {
      lineUserId,
      displayName: "LINE User",
    },
    include: {
      customerProfile: true,
    },
  });
}

async function findLineContactByLineUserId(lineUserId) {
  const prisma = getPrisma();

  return prisma.lineContact.findUnique({
    where: { lineUserId },
  });
}

async function findVerifiedLineContactByLineUserId(lineUserId) {
  const prisma = getPrisma();

  return prisma.lineContact.findFirst({
    where: {
      lineUserId,
      isVerified: true,
    },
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
  });
}

async function registerVerifiedLineContact({
  lineUserId,
  customerProfileId,
  displayName,
  pictureUrl,
  citizenIdLast4,
  phoneLast4,
}) {
  const prisma = getPrisma();

  return prisma.lineContact.upsert({
    where: { lineUserId },
    update: {
      displayName,
      pictureUrl,
      isVerified: true,
      customerProfileId: customerProfileId ? BigInt(customerProfileId) : null,
      citizenIdLast4,
      phoneLast4,
      verifiedAt: new Date(),
    },
    create: {
      lineUserId,
      displayName,
      pictureUrl,
      isVerified: true,
      customerProfileId: customerProfileId ? BigInt(customerProfileId) : null,
      citizenIdLast4,
      phoneLast4,
      verifiedAt: new Date(),
    },
  });
}

async function findLineCustomersForHead() {
  const prisma = getPrisma();

  const lineContacts = await prisma.lineContact.findMany({
    orderBy: {
      updatedAt: "desc",
    },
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
      conversations: {
        orderBy: {
          lastMessageAt: "desc",
        },
        take: 5,
        include: {
          messages: {
            orderBy: {
              createdAt: "desc",
            },
            take: 1,
          },
        },
      },
    },
  });

  return lineContacts.map(serializeRegisteredCustomer);
}

module.exports = {
  findLineContactByLineUserId,
  findVerifiedLineContactByLineUserId,
  findLineCustomersForHead,
  findOrCreateLineContact,
  registerVerifiedLineContact,
};
