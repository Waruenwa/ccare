function formatMoney(value) {
  const amount = Number(value || 0);

  return amount.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function toPublicCustomerDocument({ lineUserId, displayName, internalCustomer }) {
  const now = new Date().toISOString();

  return {
    lineUserId,
    displayName: displayName || "LINE Customer",
    verified: true,
    verifiedAt: now,
    source: {
      system: "SQL Server",
      internalCustomerId: internalCustomer.id,
    },
    customer: {
      publicName: internalCustomer.fullName,
      phoneLast4: internalCustomer.phoneNumber.slice(-4),
    },
    contracts: internalCustomer.contracts.map((contract) => ({
      contractNumber: contract.contractNumber,
      productName: contract.productName,
      status: contract.status,
      outstandingBalance: contract.outstandingBalance,
      outstandingBalanceText: formatMoney(contract.outstandingBalance),
      nextDueDate: contract.nextDueDate,
      paymentUrl: contract.paymentUrl || "",
      receiptUrl: contract.receiptUrl || "",
    })),
    allowedForLine: [
      "customer.publicName",
      "customer.phoneLast4",
      "contracts.contractNumber",
      "contracts.productName",
      "contracts.status",
      "contracts.outstandingBalance",
      "contracts.nextDueDate",
      "contracts.paymentUrl",
      "contracts.receiptUrl",
    ],
    blockedInternalFields: [
      "citizenId",
      "address",
      "email",
      "guarantors",
      "internalNotes",
      "internalRiskLevel",
      "internalCollector",
      "internalRemark",
    ],
  };
}

module.exports = {
  toPublicCustomerDocument,
};
