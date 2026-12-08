const { getPrisma } = require("../config/db");

function normalizeText(value) {
  return String(value || "").trim();
}

function digitsOnly(value) {
  return normalizeText(value).replace(/\D/g, "");
}

function toNumber(value) {
  if (value === null || value === undefined) {
    return null;
  }

  return Number(value);
}

function serializeCustomer(customer) {
  const contracts = customer.contracts || [];
  const overdueContracts = contracts.filter((contract) => toNumber(contract.overdueAmount) > 0);
  const totalOverdueAmount = contracts.reduce(
    (total, contract) => total + (toNumber(contract.overdueAmount) || 0),
    0
  );
  const totalOutstandingBalance = contracts.reduce(
    (total, contract) => total + (toNumber(contract.outstandingBalance) || 0),
    0
  );
  const maxDaysPastDue = contracts.reduce(
    (max, contract) => Math.max(max, Number(contract.daysPastDue || 0)),
    0
  );
  const highestRiskContract =
    contracts.find((contract) => contract.riskLevel === "HIGH") ||
    contracts.find((contract) => contract.riskLevel === "MEDIUM") ||
    contracts[0] ||
    null;

  return {
    id: customer.id.toString(),
    customerCode: customer.customerCode,
    citizenId: customer.citizenId,
    firstName: customer.firstName,
    lastName: customer.lastName,
    fullName: `${customer.firstName} ${customer.lastName}`.trim(),
    phoneNumber: customer.phoneNumber,
    email: customer.email,
    companyName: customer.companyName,
    address: customer.address,
    age: customer.age,
    occupation: customer.occupation,
    status: customer.status,
    summary: {
      totalContracts: contracts.length,
      activeContracts: contracts.filter((contract) => contract.status === "ACTIVE").length,
      overdueContracts: overdueContracts.length,
      totalOverdueAmount,
      totalOutstandingBalance,
      maxDaysPastDue,
      nextDueDate: highestRiskContract?.nextDueDate || null,
      riskLevel: highestRiskContract?.riskLevel || "LOW",
    },
    contracts: contracts.map((contract) => ({
      id: contract.id.toString(),
      contractNumber: contract.contractNumber,
      productName: contract.productName,
      companyName: contract.companyName,
      status: contract.status,
      startDate: contract.startDate,
      installmentCurrent: contract.installmentCurrent,
      installmentTotal: contract.installmentTotal,
      outstandingBalance: toNumber(contract.outstandingBalance),
      overdueAmount: toNumber(contract.overdueAmount),
      daysPastDue: contract.daysPastDue,
      nextDueDate: contract.nextDueDate,
      riskLevel: contract.riskLevel,
      vehicles: (contract.vehicles || []).map((vehicle) => ({
        id: vehicle.id.toString(),
        registrationNo: vehicle.registrationNo,
        province: vehicle.province,
        brand: vehicle.brand,
        model: vehicle.model,
      })),
    })),
    guarantors: (customer.guarantors || []).map((guarantor) => ({
      id: guarantor.id.toString(),
      fullName: guarantor.fullName,
      citizenId: guarantor.citizenId,
      phoneNumber: guarantor.phoneNumber,
      relationship: guarantor.relationship,
      age: guarantor.age,
      address: guarantor.address,
      companyName: guarantor.companyName,
    })),
    vehicles: (customer.vehicles || []).map((vehicle) => ({
      id: vehicle.id.toString(),
      contractId: vehicle.contractId?.toString?.() || null,
      registrationNo: vehicle.registrationNo,
      province: vehicle.province,
      brand: vehicle.brand,
      model: vehicle.model,
    })),
    payments: (customer.payments || []).map((payment) => ({
      id: payment.id.toString(),
      contractId: payment.contractId?.toString?.() || null,
      paymentDate: payment.paymentDate,
      amount: toNumber(payment.amount),
      channel: payment.channel,
      receiptNumber: payment.receiptNumber,
      status: payment.status,
      remainingBalance: toNumber(payment.remainingBalance),
    })),
    contactLogs: (customer.contactLogs || []).map((contactLog) => ({
      id: contactLog.id.toString(),
      contractId: contactLog.contractId?.toString?.() || null,
      contactedAt: contactLog.contactedAt,
      contactedBy: contactLog.contactedBy,
      channel: contactLog.channel,
      result: contactLog.result,
      detail: contactLog.detail,
      promiseToPayDate: contactLog.promiseToPayDate,
    })),
    lineContacts: (customer.lineContacts || []).map((lineContact) => ({
      id: lineContact.id.toString(),
      lineUserId: lineContact.lineUserId,
      displayName: lineContact.displayName,
      isVerified: lineContact.isVerified,
      verifiedAt: lineContact.verifiedAt,
    })),
  };
}

function buildSearchWhere(filters) {
  const query = normalizeText(filters.query);
  const citizenId = digitsOnly(filters.citizenId);
  const contractNumber = normalizeText(filters.contractNumber);
  const firstName = normalizeText(filters.firstName);
  const lastName = normalizeText(filters.lastName);
  const phoneNumber = digitsOnly(filters.phoneNumber);
  const vehicleRegistration = normalizeText(filters.vehicleRegistration);
  const clauses = [];

  if (query) {
    const queryDigits = digitsOnly(query);

    return {
      OR: [
        { customerCode: { contains: query } },
        { citizenId: { contains: queryDigits || query } },
        { firstName: { contains: query } },
        { lastName: { contains: query } },
        { phoneNumber: { contains: queryDigits || query } },
        {
          contracts: {
            some: {
              contractNumber: { contains: query },
            },
          },
        },
        {
          vehicles: {
            some: {
              registrationNo: { contains: query },
            },
          },
        },
      ],
    };
  }

  if (citizenId) {
    clauses.push({ citizenId: { contains: citizenId } });
  }

  if (contractNumber) {
    clauses.push({
      contracts: {
        some: {
          contractNumber: { contains: contractNumber },
        },
      },
    });
  }

  if (firstName) {
    clauses.push({ firstName: { contains: firstName } });
  }

  if (lastName) {
    clauses.push({ lastName: { contains: lastName } });
  }

  if (phoneNumber) {
    clauses.push({
      OR: [
        { phoneNumber: { contains: phoneNumber } },
        {
          guarantors: {
            some: {
              phoneNumber: { contains: phoneNumber },
            },
          },
        },
      ],
    });
  }

  if (vehicleRegistration) {
    clauses.push({
      vehicles: {
        some: {
          registrationNo: { contains: vehicleRegistration },
        },
      },
    });
  }

  return clauses.length ? { AND: clauses } : {};
}

async function searchCustomerProfiles(filters = {}) {
  const prisma = getPrisma();
  const hasSearchValue = [
    filters.query,
    filters.citizenId,
    filters.contractNumber,
    filters.firstName,
    filters.lastName,
    filters.phoneNumber,
    filters.vehicleRegistration,
  ].some((value) => normalizeText(value));

  if (!hasSearchValue) {
    return [];
  }

  const customers = await prisma.customerProfile.findMany({
    where: buildSearchWhere(filters),
    orderBy: {
      updatedAt: "desc",
    },
    take: 50,
    include: {
      contracts: {
        orderBy: {
          createdAt: "desc",
        },
        take: 5,
        include: {
          vehicles: true,
        },
      },
      guarantors: {
        orderBy: {
          createdAt: "desc",
        },
        take: 5,
      },
      lineContacts: {
        orderBy: {
          updatedAt: "desc",
        },
        take: 3,
      },
      vehicles: {
        orderBy: {
          updatedAt: "desc",
        },
        take: 5,
      },
      payments: {
        orderBy: {
          paymentDate: "desc",
        },
        take: 6,
      },
      contactLogs: {
        orderBy: {
          contactedAt: "desc",
        },
        take: 6,
      },
    },
  });

  return customers.map(serializeCustomer);
}

module.exports = {
  searchCustomerProfiles,
};
